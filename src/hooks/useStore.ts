import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { type AppData, type Chapter, type Status } from '../types';
import { useNetwork } from './useNetwork';

const CACHE_KEY = 'medstudy_offline_cache';
const QUEUE_KEY = 'medstudy_sync_queue';

interface QueueItem {
    id: string;
    type: 'ADD_UE' | 'DELETE_UE' | 'ADD_SUBJECT' | 'DELETE_SUBJECT' | 'ADD_CHAPTER' | 'DELETE_CHAPTER' | 'UPDATE_STATUS';
    payload: any;
    timestamp: number;
}

// Ordre de priorité pour la synchronisation (Parents avant Enfants)
const SYNC_PRIORITY = {
    'ADD_UE': 1,
    'ADD_SUBJECT': 2,
    'ADD_CHAPTER': 3,
    'UPDATE_STATUS': 4,
    'DELETE_CHAPTER': 5,
    'DELETE_SUBJECT': 6,
    'DELETE_UE': 7
};

export function useStore() {
    const isOnline = useNetwork();

    const [data, setData] = useState<AppData>(() => {
        const cached = localStorage.getItem(CACHE_KEY);
        return cached ? JSON.parse(cached) : { ues: [], subjects: [], chapters: [] };
    });

    const [queue, setQueue] = useState<QueueItem[]>(() => {
        const cachedQueue = localStorage.getItem(QUEUE_KEY);
        return cachedQueue ? JSON.parse(cachedQueue) : [];
    });

    const [isSyncing, setIsSyncing] = useState(false); // Nouvel état pour voir si ça charge

    useEffect(() => {
        localStorage.setItem(CACHE_KEY, JSON.stringify(data));
        localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
    }, [data, queue]);

    // Tenter une synchro automatique si le réseau revient
    useEffect(() => {
        if (isOnline && queue.length > 0 && !isSyncing) {
            processQueue();
        }
        if (isOnline) {
            fetchLatestData();
        }
    }, [isOnline]);

    const processQueue = async () => {
        if (queue.length === 0 || isSyncing) return;
        setIsSyncing(true);

        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
            setIsSyncing(false);
            return;
        }

        // 1. On trie la file d'attente pour respecter l'ordre (UE -> Matière -> Chapitre)
        // On copie la file pour ne pas modifier l'état directement
        const sortedQueue = [...queue].sort((a, b) => {
            const priorityA = SYNC_PRIORITY[a.type] || 99;
            const priorityB = SYNC_PRIORITY[b.type] || 99;
            return priorityA - priorityB || a.timestamp - b.timestamp;
        });

        const processedIds: string[] = [];

        for (const item of sortedQueue) {
            try {
                let error = null;
                const payload = { ...item.payload, user_id: user.id };

                switch (item.type) {
                    case 'ADD_UE':
                        ({ error } = await supabase.from('ues').insert(payload).select()); // .select() aide parfois à valider l'insert
                        break;
                    case 'ADD_SUBJECT':
                        ({ error } = await supabase.from('subjects').insert({
                            id: payload.id,
                            name: payload.name,
                            ue_id: payload.ueId, // Conversion camelCase -> snake_case
                            user_id: user.id
                        }));
                        break;
                    case 'ADD_CHAPTER':
                        ({ error } = await supabase.from('chapters').insert({
                            id: payload.id,
                            name: payload.name,
                            status: payload.status,
                            subject_id: payload.subjectId, // Conversion camelCase -> snake_case
                            created_at: payload.createdAt,
                            user_id: user.id
                        }));
                        break;
                    case 'UPDATE_STATUS':
                        ({ error } = await supabase.from('chapters').update({ status: payload.status }).eq('id', payload.id));
                        break;
                    case 'DELETE_CHAPTER':
                        ({ error } = await supabase.from('chapters').delete().eq('id', payload.id));
                        break;
                    case 'DELETE_SUBJECT':
                        ({ error } = await supabase.from('subjects').delete().eq('id', payload.id));
                        break;
                    case 'DELETE_UE':
                        ({ error } = await supabase.from('ues').delete().eq('id', payload.id));
                        break;
                }

                if (!error) {
                    processedIds.push(item.id);
                } else {
                    console.error(`Erreur synchro ${item.type}:`, error);
                    // Si c'est une erreur de "Clé étrangère" (le parent n'existe pas), on laisse dans la file
                    // Si c'est une erreur "Dupliquée" (déjà envoyé), on considère comme traité
                    if (error.code === '23505') processedIds.push(item.id);
                }

            } catch (err) {
                console.error("Crash sync:", err);
            }
        }

        // On retire de la file uniquement ce qui a réussi
        setQueue(prev => prev.filter(item => !processedIds.includes(item.id)));

        // On recharge les données fraiches après la synchro
        await fetchLatestData();
        setIsSyncing(false);
    };

    const fetchLatestData = async () => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const [uesRes, subRes, chapRes] = await Promise.all([
                supabase.from('ues').select('*'),
                supabase.from('subjects').select('*'),
                supabase.from('chapters').select('*'),
            ]);

            if (!uesRes.error && !subRes.error && !chapRes.error) {
                // Normalisation des données venant de la DB
                const formattedSubjects = (subRes.data || []).map((s: any) => ({
                    ...s,
                    ueId: s.ue_id
                }));

                const formattedChapters = (chapRes.data || []).map((c: any) => ({
                    ...c,
                    subjectId: c.subject_id,
                    createdAt: c.created_at
                }));

                // Si la file est vide, on fait confiance au serveur
                // Sinon, on garde le local pour éviter que l'interface "saute" pendant la synchro
                if (queue.length === 0) {
                    setData({
                        ues: uesRes.data || [],
                        subjects: formattedSubjects,
                        chapters: formattedChapters,
                    });
                }
            }
        } catch (e) {
            console.error("Erreur fetch:", e);
        }
    };

    const addToQueue = (type: QueueItem['type'], payload: any) => {
        const newItem: QueueItem = {
            id: crypto.randomUUID(),
            type,
            payload,
            timestamp: Date.now()
        };
        setQueue(prev => [...prev, newItem]);

        // Essai de synchro rapide si en ligne
        if (isOnline && !isSyncing) {
            setTimeout(() => processQueue(), 500);
        }
    };

    // --- ACTIONS ---

    const addUE = (name: string, color: string) => {
        const newUE = { id: crypto.randomUUID(), name, color };
        setData(prev => ({ ...prev, ues: [...prev.ues, newUE] }));
        addToQueue('ADD_UE', newUE);
    };

    const deleteUE = (id: string) => {
        // Optimistic update
        setData(prev => ({
            ...prev,
            ues: prev.ues.filter(u => u.id !== id),
            subjects: prev.subjects.filter(s => s.ueId !== id && (s as any).ue_id !== id),
            chapters: prev.chapters.filter(c => {
                const s = prev.subjects.find(sub => sub.id === (c.subjectId || (c as any).subject_id));
                return s && s.ueId !== id && (s as any).ue_id !== id;
            })
        }));
        addToQueue('DELETE_UE', { id });
    };

    const addSubject = (name: string, ueId: string) => {
        const newSubject = { id: crypto.randomUUID(), name, ueId };
        setData(prev => ({ ...prev, subjects: [...prev.subjects, newSubject] }));
        addToQueue('ADD_SUBJECT', newSubject);
    };

    const deleteSubject = (id: string) => {
        setData(prev => ({
            ...prev,
            subjects: prev.subjects.filter(s => s.id !== id),
            chapters: prev.chapters.filter(c => (c.subjectId || (c as any).subject_id) !== id)
        }));
        addToQueue('DELETE_SUBJECT', { id });
    };

    const addChapter = (name: string, subjectId: string) => {
        const newChapter: Chapter = {
            id: crypto.randomUUID(),
            name,
            status: 'Non débuté',
            subjectId,
            createdAt: Date.now(),
        };
        setData(prev => ({ ...prev, chapters: [...prev.chapters, newChapter] }));
        addToQueue('ADD_CHAPTER', newChapter);
    };

    const updateChapterStatus = (id: string, status: Status) => {
        setData(prev => ({
            ...prev,
            chapters: prev.chapters.map(c => c.id === id ? { ...c, status } : c)
        }));
        addToQueue('UPDATE_STATUS', { id, status });
    };

    const deleteChapter = (id: string) => {
        setData(prev => ({
            ...prev,
            chapters: prev.chapters.filter(c => c.id !== id)
        }));
        addToQueue('DELETE_CHAPTER', { id });
    };

    // On expose la fonction de synchro manuelle (forceSync)
    return {
        data,
        queueSize: queue.length, // Pour afficher le nombre d'éléments en attente
        isSyncing,
        forceSync: processQueue, // Fonction pour le bouton
        addUE, deleteUE,
        addSubject, deleteSubject,
        addChapter, updateChapterStatus, deleteChapter,
    };
}