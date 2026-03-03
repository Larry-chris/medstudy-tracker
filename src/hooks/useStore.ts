import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { type AppData, type Subject, type Chapter, type Status } from '../types';
import { useNetwork } from './useNetwork';

const CACHE_KEY = 'medstudy_offline_cache';
const QUEUE_KEY = 'medstudy_sync_queue';

interface QueueItem {
    id: string;
    type: 'ADD_UE' | 'DELETE_UE' | 'ADD_SUBJECT' | 'DELETE_SUBJECT' | 'ADD_CHAPTER' | 'DELETE_CHAPTER' | 'UPDATE_STATUS';
    payload: any;
    timestamp: number;
}

export function useStore() {
    const isOnline = useNetwork();

    // 1. Données de l'interface (chargées du cache)
    const [data, setData] = useState<AppData>(() => {
        const cached = localStorage.getItem(CACHE_KEY);
        return cached ? JSON.parse(cached) : { ues: [], subjects: [], chapters: [] };
    });

    // 2. File d'attente
    const [queue, setQueue] = useState<QueueItem[]>(() => {
        const cachedQueue = localStorage.getItem(QUEUE_KEY);
        return cachedQueue ? JSON.parse(cachedQueue) : [];
    });

    const [loading, setLoading] = useState(true);

    // Sauvegarde auto
    useEffect(() => {
        localStorage.setItem(CACHE_KEY, JSON.stringify(data));
        localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
    }, [data, queue]);

    // Synchro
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
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const newQueue = [...queue];

        for (let i = 0; i < newQueue.length; i++) {
            const item = newQueue[i];
            let error = null;

            try {
                const payload = { ...item.payload, user_id: user.id };

                switch (item.type) {
                    case 'ADD_UE':
                        ({ error } = await supabase.from('ues').insert(payload));
                        break;
                    case 'DELETE_UE':
                        ({ error } = await supabase.from('ues').delete().eq('id', payload.id));
                        break;
                    case 'ADD_SUBJECT':
                        const subjectPayload = {
                            id: payload.id,
                            name: payload.name,
                            ue_id: payload.ueId,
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

                if (!error) newQueue[i] = { ...item, id: 'PROCESSED' };
            } catch (err) {
                console.error("Crash sync:", err);
            }
        }

        const remainingQueue = newQueue.filter(item => item.id !== 'PROCESSED');
        setQueue(remainingQueue);

        if (remainingQueue.length === 0) fetchLatestData();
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
                if (queue.length === 0) {
                    // CORRECTION ICI : On normalise les données (snake_case -> camelCase)
                    // pour que l'application comprenne bien les liens
                    const formattedSubjects = (subRes.data || []).map((s: any) => ({
                        ...s,
                        ueId: s.ue_id // On convertit ue_id en ueId
                    }));

                    const formattedChapters = (chapRes.data || []).map((c: any) => ({
                        ...c,
                        subjectId: c.subject_id, // On convertit subject_id en subjectId
                        createdAt: c.created_at
                    }));

                    setData({
                        ues: uesRes.data || [],
                        subjects: formattedSubjects,
                        chapters: formattedChapters,
                    });
                }
            }
        } finally {
            setLoading(false);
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
        if (isOnline) setTimeout(() => processQueue(), 500);
    };


    // --- ACTIONS UTILISATEUR (CORRIGÉES POUR LA SUPPRESSION EN CASCADE) ---

    const addUE = (name: string, color: string) => {
        const newUE = { id: crypto.randomUUID(), name, color };
        setData((prev) => ({ ...prev, ues: [...prev.ues, newUE] }));
        addToQueue('ADD_UE', newUE);
    };

    const deleteUE = (id: string) => {
        setData((prev) => {
            // 1. On identifie les matières qui vont être supprimées
            const subjectIdsToDelete = prev.subjects
                .filter(s => s.ueId === id || (s as any).ue_id === id)
                .map(s => s.id);

            return {
                ...prev,
                // Supprimer l'UE
                ues: prev.ues.filter((ue) => ue.id !== id),
                // Supprimer les matières de l'UE
                subjects: prev.subjects.filter((s) => s.ueId !== id && (s as any).ue_id !== id),
                // Supprimer les chapitres liés aux matières supprimées
                chapters: prev.chapters.filter((c) => {
                    const sId = c.subjectId || (c as any).subject_id;
                    return !subjectIdsToDelete.includes(sId);
                }),
            };
        });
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
            // Supprimer la matière
            subjects: prev.subjects.filter((s) => s.id !== id),
            // Supprimer les chapitres de la matière
            chapters: prev.chapters.filter((c) => {
                const sId = c.subjectId || (c as any).subject_id;
                return sId !== id;
            }),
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