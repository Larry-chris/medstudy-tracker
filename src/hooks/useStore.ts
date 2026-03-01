import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { type AppData, type Subject, type Chapter, type Status } from '../types';

export function useStore() {
    const [data, setData] = useState<AppData>({ ues: [], subjects: [], chapters: [] });
    const [loading, setLoading] = useState(true);

    // Charger les données depuis Supabase au démarrage
    useEffect(() => {
        fetchData();
    }, []);

    async function fetchData() {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const [uesRes, subRes, chapRes] = await Promise.all([
                supabase.from('ues').select('*'),
                supabase.from('subjects').select('*'),
                supabase.from('chapters').select('*'),
            ]);

            if (uesRes.error) throw uesRes.error;
            if (subRes.error) throw subRes.error;
            if (chapRes.error) throw chapRes.error;

            setData({
                ues: uesRes.data || [],
                subjects: subRes.data || [],
                chapters: chapRes.data || [],
            });
        } catch (error) {
            console.error('Erreur chargement:', error);
        } finally {
            setLoading(false);
        }
    }

    // Ajout d'une UE
    const addUE = async (name: string, color: string) => {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const newUE = { id: crypto.randomUUID(), name, color, user_id: user.id };

        // Mise à jour immédiate (optimiste)
        setData((prev) => ({ ...prev, ues: [...prev.ues, newUE] }));

        // Sauvegarde en base
        const { error } = await supabase.from('ues').insert(newUE);
        if (error) {
            console.error(error);
            alert("Erreur lors de la sauvegarde !");
            fetchData(); // On recharge en cas d'erreur
        }
    };

    const deleteUE = async (id: string) => {
        setData((prev) => ({
            ...prev,
            ues: prev.ues.filter((ue) => ue.id !== id),
            subjects: prev.subjects.filter((s) => s.ueId !== id),
            chapters: prev.chapters.filter((c) => {
                const subject = prev.subjects.find((s) => s.id === c.subjectId);
                return subject && subject.ueId !== id;
            }),
        }));
        await supabase.from('ues').delete().eq('id', id);
    };

    // Ajout d'une Matière
    const addSubject = async (name: string, ueId: string) => {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const newSubject = { id: crypto.randomUUID(), name, ue_id: ueId, user_id: user.id };

        // Note: on adapte le nom de la colonne pour le frontend (ueId vs ue_id)
        const subjectForState: Subject = { id: newSubject.id, name, ueId };

        setData((prev) => ({ ...prev, subjects: [...prev.subjects, subjectForState] }));
        await supabase.from('subjects').insert(newSubject);
    };

    const deleteSubject = async (id: string) => {
        setData((prev) => ({
            ...prev,
            subjects: prev.subjects.filter((s) => s.id !== id),
            chapters: prev.chapters.filter((c) => c.subjectId !== id),
        }));
        await supabase.from('subjects').delete().eq('id', id);
    };

    // Ajout d'un Chapitre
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
        await supabase.from('chapters').insert(newChapter);
    };

    const updateChapterStatus = async (id: string, status: Status) => {
        setData((prev) => ({
            ...prev,
            chapters: prev.chapters.map((c) => c.id === id ? { ...c, status } : c),
        }));
        await supabase.from('chapters').update({ status }).eq('id', id);
    };

    const deleteChapter = async (id: string) => {
        setData((prev) => ({
            ...prev,
            chapters: prev.chapters.filter((c) => c.id !== id),
        }));
        await supabase.from('chapters').delete().eq('id', id);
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