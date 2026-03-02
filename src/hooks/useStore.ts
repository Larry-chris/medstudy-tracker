import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { type AppData, type Subject, type Chapter, type Status } from '../types'; // J'ai retiré 'UE' ici

const CACHE_KEY = 'medstudy_offline_cache';

export function useStore() {
    // 1. On charge IMMÉDIATEMENT le cache local si disponible
    const [data, setData] = useState<AppData>(() => {
        const cached = localStorage.getItem(CACHE_KEY);
        return cached ? JSON.parse(cached) : { ues: [], subjects: [], chapters: [] };
    });

    const [loading, setLoading] = useState(true);

    // 2. On sauvegarde dans le cache à chaque changement
    useEffect(() => {
        localStorage.setItem(CACHE_KEY, JSON.stringify(data));
    }, [data]);

    // 3. Au démarrage, on essaie quand même de récupérer les dernières données en ligne
    useEffect(() => {
        fetchData();
    }, []);

    async function fetchData() {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) {
                setLoading(false);
                return;
            }

            const [uesRes, subRes, chapRes] = await Promise.all([
                supabase.from('ues').select('*'),
                supabase.from('subjects').select('*'),
                supabase.from('chapters').select('*'),
            ]);

            if (uesRes.error || subRes.error || chapRes.error) {
                console.log("Mode hors-ligne : utilisation des données en cache");
                setLoading(false);
                return;
            }

            setData({
                ues: uesRes.data || [],
                subjects: subRes.data || [],
                chapters: chapRes.data || [],
            });
        } catch (error) {
            console.log("Erreur de connexion, cache conservé.");
        } finally {
            setLoading(false);
        }
    }

    // --- ACTIONS ---

    const addUE = async (name: string, color: string) => {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const newUE = { id: crypto.randomUUID(), name, color, user_id: user.id };

        // Mise à jour optimiste
        setData((prev) => ({ ...prev, ues: [...prev.ues, newUE] }));

        const { error } = await supabase.from('ues').insert(newUE);
        if (error) {
            alert("Attention : Tu sembles hors-ligne. Modification non sauvegardée sur le serveur.");
            fetchData();
        }
    };

    const deleteUE = async (id: string) => {
        const previousData = data;
        setData((prev) => ({
            ...prev,
            ues: prev.ues.filter((ue) => ue.id !== id),
            subjects: prev.subjects.filter((s) => s.ueId !== id),
            chapters: prev.chapters.filter((c) => {
                const subject = prev.subjects.find((s) => s.id === c.subjectId);
                return subject && subject.ueId !== id;
            }),
        }));

        const { error } = await supabase.from('ues').delete().eq('id', id);
        if (error) {
            alert("Pas de connexion : Suppression impossible.");
            setData(previousData);
        }
    };

    const addSubject = async (name: string, ueId: string) => {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const newSubject = { id: crypto.randomUUID(), name, ue_id: ueId, user_id: user.id };
        const subjectForState: Subject = { id: newSubject.id, name, ueId };

        setData((prev) => ({ ...prev, subjects: [...prev.subjects, subjectForState] }));

        const { error } = await supabase.from('subjects').insert(newSubject);
        if (error) {
            alert("Mode hors-ligne : Impossible d'ajouter une matière.");
            fetchData();
        }
    };

    const deleteSubject = async (id: string) => {
        const previousData = data;
        setData((prev) => ({
            ...prev,
            subjects: prev.subjects.filter((s) => s.id !== id),
            chapters: prev.chapters.filter((c) => c.subjectId !== id),
        }));

        const { error } = await supabase.from('subjects').delete().eq('id', id);
        if (error) {
            alert("Mode hors-ligne : Impossible de supprimer.");
            setData(previousData);
        }
    };

    const addChapter = async (name: string, subjectId: string) => {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const newChapter = {
            id: crypto.randomUUID(),
            name,
            status: 'Non débuté',
            subject_id: subjectId,
            created_at: Date.now(),
            user_id: user.id
        };

        const chapterForState: Chapter = {
            id: newChapter.id,
            name,
            status: 'Non débuté' as Status,
            subjectId,
            createdAt: newChapter.created_at
        };

        setData((prev) => ({ ...prev, chapters: [...prev.chapters, chapterForState] }));

        const { error } = await supabase.from('chapters').insert(newChapter);
        if (error) {
            alert("Mode hors-ligne : Impossible d'ajouter un chapitre.");
            fetchData();
        }
    };

    const updateChapterStatus = async (id: string, status: Status) => {
        setData((prev) => ({
            ...prev,
            chapters: prev.chapters.map((c) => c.id === id ? { ...c, status } : c),
        }));

        const { error } = await supabase.from('chapters').update({ status }).eq('id', id);
        if (error) {
            console.error("Erreur sauvegarde statut (hors-ligne)");
        }
    };

    const deleteChapter = async (id: string) => {
        const previousData = data;
        setData((prev) => ({
            ...prev,
            chapters: prev.chapters.filter((c) => c.id !== id),
        }));

        const { error } = await supabase.from('chapters').delete().eq('id', id);
        if (error) {
            alert("Mode hors-ligne : Impossible de supprimer.");
            setData(previousData);
        }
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