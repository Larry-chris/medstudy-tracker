import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { type AppData, type Subject, type Chapter, type Status } from '../types';
import { useNetwork } from './useNetwork';

const CACHE_KEY = 'medstudy_offline_cache';
const QUEUE_KEY = 'medstudy_sync_queue';

// Structure d'une action en attente
interface QueueItem {
    id: string; // ID unique de l'action
    type: 'ADD_UE' | 'DELETE_UE' | 'ADD_SUBJECT' | 'DELETE_SUBJECT' | 'ADD_CHAPTER' | 'DELETE_CHAPTER' | 'UPDATE_STATUS';
    payload: any; // Les données à envoyer (ex: nom, id, couleur...)
    timestamp: number;
}

export function useStore() {
    const isOnline = useNetwork();

    // 1. Données de l'interface (chargées du cache)
    const [data, setData] = useState<AppData>(() => {
        const cached = localStorage.getItem(CACHE_KEY);
        return cached ? JSON.parse(cached) : { ues: [], subjects: [], chapters: [] };
    });

    // 2. File d'attente des actions hors-ligne
    const [queue, setQueue] = useState<QueueItem[]>(() => {
        const cachedQueue = localStorage.getItem(QUEUE_KEY);
        return cachedQueue ? JSON.parse(cachedQueue) : [];
    });

    const [loading, setLoading] = useState(true);

    // Sauvegarde automatique du cache et de la queue
    useEffect(() => {
        localStorage.setItem(CACHE_KEY, JSON.stringify(data));
        localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
    }, [data, queue]);

    // Synchronisation au démarrage et quand le réseau revient
    useEffect(() => {
        if (isOnline) {
            processQueue();
            fetchLatestData();
        } else {
            setLoading(false);
        }
    }, [isOnline]);

    // --- MOTEUR DE SYNCHRONISATION ---

    const processQueue = async () => {
        if (queue.length === 0) return;

        console.log(`Synchronisation de ${queue.length} actions en attente...`);
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return; // Pas connecté, on attend

        const newQueue = [...queue];

        // On traite les actions une par une
        // Note: On utilise une boucle for classique pour attendre chaque requête
        for (let i = 0; i < newQueue.length; i++) {
            const item = newQueue[i];
            let error = null;

            try {
                // Injection de l'ID utilisateur si manquant
                const payload = { ...item.payload, user_id: user.id };

                switch (item.type) {
                    case 'ADD_UE':
                        ({ error } = await supabase.from('ues').insert(payload));
                        break;
                    case 'DELETE_UE':
                        ({ error } = await supabase.from('ues').delete().eq('id', payload.id));
                        break;
                    case 'ADD_SUBJECT':
                        // Adaptation nom colonne frontend/backend
                        const subjectPayload = {
                            id: payload.id,
                            name: payload.name,
                            ue_id: payload.ueId, // Attention à la casse
                            user_id: user.id
                        };
                        ({ error } = await supabase.from('subjects').insert(subjectPayload));
                        break;
                    case 'DELETE_SUBJECT':
                        ({ error } = await supabase.from('subjects').delete().eq('id', payload.id));
                        break;
                    case 'ADD_CHAPTER':
                        const chapterPayload = {
                            id: payload.id,
                            name: payload.name,
                            status: payload.status,
                            subject_id: payload.subjectId,
                            created_at: payload.createdAt,
                            user_id: user.id
                        };
                        ({ error } = await supabase.from('chapters').insert(chapterPayload));
                        break;
                    case 'DELETE_CHAPTER':
                        ({ error } = await supabase.from('chapters').delete().eq('id', payload.id));
                        break;
                    case 'UPDATE_STATUS':
                        ({ error } = await supabase.from('chapters').update({ status: payload.status }).eq('id', payload.id));
                        break;
                }

                if (!error) {
                    // Succès : on marque l'élément comme traité (on le retirera après la boucle)
                    newQueue[i] = { ...item, id: 'PROCESSED' };
                } else {
                    console.error("Erreur sync item:", item.type, error);
                    // Si erreur critique (doublon, etc), on pourrait décider de supprimer l'item
                    // Pour l'instant on le garde pour réessayer plus tard
                }

            } catch (err) {
                console.error("Crash sync:", err);
            }
        }

        // On garde seulement ce qui n'a pas été traité
        const remainingQueue = newQueue.filter(item => item.id !== 'PROCESSED');
        setQueue(remainingQueue);

        // Une fois la sync finie, on rafraîchit les données pour être sûr
        if (remainingQueue.length === 0) {
            fetchLatestData();
        }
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
                // On fusionne intelligemment : on prend le serveur, mais on garde nos modifs locales récentes si besoin
                // Ici version simple : le serveur a raison (sauf si queue non vide)
                if (queue.length === 0) {
                    setData({
                        ues: uesRes.data || [],
                        subjects: subRes.data || [],
                        chapters: chapRes.data || [],
                    });
                }
            }
        } finally {
            setLoading(false);
        }
    };

    // Helper pour ajouter à la file
    const addToQueue = (type: QueueItem['type'], payload: any) => {
        const newItem: QueueItem = {
            id: crypto.randomUUID(),
            type,
            payload,
            timestamp: Date.now()
        };
        setQueue(prev => [...prev, newItem]);

        // Si on est en ligne, on essaie de synchroniser tout de suite (sans attendre)
        if (isOnline) {
            // Petit délai pour laisser le state se mettre à jour
            setTimeout(() => processQueue(), 500);
        }
    };


    // --- ACTIONS UTILISATEUR (UI Optimiste) ---
    // Ces fonctions mettent à jour l'écran TOUT DE SUITE et ajoutent à la file d'attente

    const addUE = (name: string, color: string) => {
        const newUE = { id: crypto.randomUUID(), name, color };
        // 1. Mise à jour immédiate de l'écran
        setData((prev) => ({ ...prev, ues: [...prev.ues, newUE] }));
        // 2. Ajout à la file d'attente
        addToQueue('ADD_UE', newUE);
    };

    const deleteUE = (id: string) => {
        setData((prev) => ({
            ...prev,
            ues: prev.ues.filter((ue) => ue.id !== id),
            subjects: prev.subjects.filter((s) => s.ueId !== id),
            chapters: prev.chapters.filter((c) => {
                const subject = prev.subjects.find((s) => s.id === c.subjectId);
                return subject && subject.ueId !== id;
            }),
        }));
        addToQueue('DELETE_UE', { id });
    };

    const addSubject = (name: string, ueId: string) => {
        const newSubject: Subject = { id: crypto.randomUUID(), name, ueId };
        setData((prev) => ({ ...prev, subjects: [...prev.subjects, newSubject] }));
        addToQueue('ADD_SUBJECT', newSubject);
    };

    const deleteSubject = (id: string) => {
        setData((prev) => ({
            ...prev,
            subjects: prev.subjects.filter((s) => s.id !== id),
            chapters: prev.chapters.filter((c) => c.subjectId !== id),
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
        setData((prev) => ({ ...prev, chapters: [...prev.chapters, newChapter] }));
        addToQueue('ADD_CHAPTER', newChapter);
    };

    const updateChapterStatus = (id: string, status: Status) => {
        setData((prev) => ({
            ...prev,
            chapters: prev.chapters.map((c) => c.id === id ? { ...c, status } : c),
        }));
        addToQueue('UPDATE_STATUS', { id, status });
    };

    const deleteChapter = (id: string) => {
        setData((prev) => ({
            ...prev,
            chapters: prev.chapters.filter((c) => c.id !== id),
        }));
        addToQueue('DELETE_CHAPTER', { id });
    };

    return {
        data,
        loading,
        addUE,
        deleteUE,
        addSubject,
        deleteSubject,
        addChapter,
        updateChapterStatus,
        deleteChapter,
    };
}