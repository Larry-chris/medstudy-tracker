import { useState } from 'react';
import {
    Plus, Trash2, ChevronRight, BookOpen, GraduationCap,
    Library, ArrowLeft, Sun, Moon, Filter, LogOut, Wifi, WifiOff, Home
} from 'lucide-react';
import { useStore } from '../hooks/useStore';
import { useTheme } from '../hooks/useTheme';
import { useNetwork } from '../hooks/useNetwork';
import { StatusTracker } from './StatusTracker';
import { motion, AnimatePresence } from 'motion/react';
import { supabase } from '../lib/supabase';
import type { Chapter } from '../types';
import { STATUS_STEPS, type Status } from '../types';

// --- FONCTIONS UTILITAIRES ---

function calculateProgress(chapters: Chapter[]) {
    if (chapters.length === 0) return 0;
    const weights: Record<Status, number> = {
        'Non débuté': 0, 'Lu': 1, 'Révisé 1x': 2, 'Révisé 2x': 3, 'Révisé 3x': 4, 'Révisé 4x': 5
    };
    const totalWeight = chapters.reduce((acc, c) => acc + weights[c.status], 0);
    const maxWeight = chapters.length * 5;
    return Math.round((totalWeight / maxWeight) * 100);
}

function CircularProgress({ percentage, size = 60, strokeWidth = 5 }: { percentage: number, size?: number, strokeWidth?: number }) {
    const radius = (size - strokeWidth) / 2;
    const circumference = radius * 2 * Math.PI;
    const offset = circumference - (percentage / 100) * circumference;

    return (
        <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
            <svg className="transform -rotate-90 w-full h-full">
                <circle cx={size / 2} cy={size / 2} r={radius} stroke="currentColor" strokeWidth={strokeWidth} fill="transparent" className="text-slate-200 dark:text-slate-700" />
                <circle cx={size / 2} cy={size / 2} r={radius} stroke="currentColor" strokeWidth={strokeWidth} fill="transparent" strokeDasharray={circumference} strokeDashoffset={offset} strokeLinecap="round" className="text-emerald-500 transition-all duration-1000 ease-out" />
            </svg>
            <div className="absolute text-xs font-bold text-slate-700 dark:text-slate-200">
                {percentage}%
            </div>
        </div>
    );
}

// --- COMPOSANT PRINCIPAL ---

export default function Dashboard() {
    const { data, addUE, deleteUE, addSubject, deleteSubject, addChapter, updateChapterStatus, deleteChapter } = useStore();
    const { isDark, toggleTheme } = useTheme();
    const isOnline = useNetwork(); // <-- Indicateur de connexion

    const [selectedUEId, setSelectedUEId] = useState<string | null>(null);
    const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);

    const [isAddingUE, setIsAddingUE] = useState(false);
    const [newUEName, setNewUEName] = useState('');
    const [isAddingSubject, setIsAddingSubject] = useState(false);
    const [newSubjectName, setNewSubjectName] = useState('');
    const [isAddingChapter, setIsAddingChapter] = useState(false);
    const [newChapterName, setNewChapterName] = useState('');
    const [statusFilter, setStatusFilter] = useState<Status | 'Tous'>('Tous');

    const selectedUE = data.ues.find((u) => u.id === selectedUEId);
    const selectedSubject = data.subjects.find((s) => s.id === selectedSubjectId);

    const handleAddUE = (e: React.FormEvent) => {
        e.preventDefault();
        if (newUEName.trim()) {
            addUE(newUEName, getRandomColor());
            setNewUEName('');
            setIsAddingUE(false);
        }
    };

    const handleAddSubject = (e: React.FormEvent) => {
        e.preventDefault();
        if (newSubjectName.trim() && selectedUEId) {
            addSubject(newSubjectName, selectedUEId);
            setNewSubjectName('');
            setIsAddingSubject(false);
        }
    };

    const handleAddChapter = (e: React.FormEvent) => {
        e.preventDefault();
        if (newChapterName.trim() && selectedSubjectId) {
            addChapter(newChapterName, selectedSubjectId);
            setNewChapterName('');
            setIsAddingChapter(false);
        }
    };

    const handleLogout = async () => {
        await supabase.auth.signOut();
    };

    const currentSubjects = data.subjects.filter((s) => (s.ueId || (s as any).ue_id) === selectedUEId);
    const currentChapters = data.chapters.filter((c) => (c.subjectId || (c as any).subject_id) === selectedSubjectId);
    const filteredChapters = currentChapters.filter(c => statusFilter === 'Tous' || c.status === statusFilter);

    const totalProgress = calculateProgress(data.chapters);

    return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans pb-20 md:pb-0 transition-colors duration-200">

            <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-20 shadow-sm md:shadow-none transition-colors duration-200">
                <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
                    <div className="flex items-center gap-2 cursor-pointer" onClick={() => { setSelectedUEId(null); setSelectedSubjectId(null); }}>
                        <GraduationCap className="text-emerald-600 dark:text-emerald-500" size={28} />
                        <h1 className="text-xl font-bold tracking-tight">MedStudy</h1>
                    </div>

                    <div className="flex items-center gap-2 md:gap-3">
                        {/* Indicateur Wi-Fi */}
                        <div className={`p-2 rounded-lg flex items-center justify-center ${isOnline ? 'text-emerald-500 bg-emerald-50 dark:bg-emerald-900/20' : 'text-red-500 bg-red-50 dark:bg-red-900/20'}`} title={isOnline ? "En ligne" : "Hors ligne"}>
                            {isOnline ? <Wifi size={18} /> : <WifiOff size={18} />}
                        </div>

                        <button onClick={toggleTheme} className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
                            {isDark ? <Sun size={18} /> : <Moon size={18} />}
                        </button>

                        <button onClick={handleLogout} className="p-2 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 transition-colors">
                            <LogOut size={18} />
                        </button>
                    </div>
                </div>
            </header>

            <main className="max-w-5xl mx-auto px-4 py-4 md:py-8 grid grid-cols-1 md:grid-cols-12 gap-6">

                <div className={`md:col-span-4 space-y-6 ${selectedSubjectId ? 'hidden md:block' : 'block'}`}>

                    {/* Carte Résumé Global */}
                    {!selectedUEId && (
                        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 shadow-sm border border-slate-100 dark:border-slate-800 flex items-center justify-between">
                            <div>
                                <h2 className="text-lg font-bold text-slate-800 dark:text-white mb-1">Ma Progression</h2>
                                <div className="text-sm text-slate-500 dark:text-slate-400 flex flex-col gap-1">
                                    <span>📚 {data.ues.length} UEs</span>
                                    <span>📖 {data.subjects.length} Matières</span>
                                    <span>📝 {data.chapters.length} Chapitres</span>
                                </div>
                            </div>
                            <div className="flex flex-col items-center gap-2">
                                <CircularProgress percentage={totalProgress} size={70} strokeWidth={6} />
                                <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wide">Global</span>
                            </div>
                        </div>
                    )}

                    {/* NOUVEAU : Bouton retour global (PC) quand on est dans une UE */}
                    {selectedUEId && (
                        <button
                            onClick={() => { setSelectedUEId(null); setSelectedSubjectId(null); }}
                            className="hidden md:flex items-center gap-2 w-full p-4 bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors font-semibold"
                        >
                            <Home size={18} className="text-emerald-600 dark:text-emerald-500" />
                            Vue d'ensemble
                        </button>
                    )}

                    <div className={`bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800 overflow-hidden ${selectedUEId ? 'hidden md:block' : 'block'}`}>
                        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900">
                            <h2 className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-2">
                                <Library size={18} /> UEs
                            </h2>
                            <button onClick={() => setIsAddingUE(true)} className="p-1.5 hover:bg-emerald-100 dark:hover:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 rounded-lg transition-colors">
                                <Plus size={18} />
                            </button>
                        </div>

                        {isAddingUE && (
                            <form onSubmit={handleAddUE} className="p-3 border-b border-slate-100 dark:border-slate-800 bg-emerald-50/30 dark:bg-emerald-900/10">
                                <input autoFocus type="text" placeholder="Nom de l'UE" className="w-full px-3 py-2 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20" value={newUEName} onChange={(e) => setNewUEName(e.target.value)} />
                                <div className="flex justify-end gap-2 mt-2">
                                    <button type="button" onClick={() => setIsAddingUE(false)} className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-700 px-2 py-1">Annuler</button>
                                    <button type="submit" className="text-xs bg-emerald-600 text-white px-3 py-1 rounded-md hover:bg-emerald-700">Ajouter</button>
                                </div>
                            </form>
                        )}

                        <div className="max-h-[calc(100vh-200px)] md:max-h-[300px] overflow-y-auto">
                            {data.ues.length === 0 && !isAddingUE && <div className="p-8 text-center text-slate-400 text-sm">Aucune UE.</div>}
                            {data.ues.map((ue) => {
                                const ueChapters = data.chapters.filter(c => data.subjects.some(s => s.id === (c.subjectId || (c as any).subject_id) && (s.ueId || (s as any).ue_id) === ue.id));
                                const progress = calculateProgress(ueChapters);

                                return (
                                    <div key={ue.id} onClick={() => { setSelectedUEId(ue.id); setSelectedSubjectId(null); }} className={`group flex items-center justify-between p-4 md:p-3 cursor-pointer border-l-4 transition-all ${selectedUEId === ue.id ? 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-500' : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}>
                                        <div className="flex-1 min-w-0 pr-4">
                                            <div className="flex items-center gap-3">
                                                <div className={`w-3 h-3 rounded-full shrink-0 ${ue.color}`} />
                                                <span className="font-medium text-sm truncate">{ue.name}</span>
                                            </div>
                                            <div className="ml-6 mt-2 h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                                <div className="h-full bg-emerald-500 rounded-full transition-all duration-500" style={{ width: `${progress}%` }} />
                                            </div>
                                        </div>
                                        {/* MODIFICATION ICI : Toujours visible sur mobile, hover sur PC */}
                                        <button onClick={(e) => { e.stopPropagation(); if (confirm('Supprimer cette UE ?')) deleteUE(ue.id); }} className="p-2 text-slate-400 hover:text-red-500 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                                            <Trash2 size={16} />
                                        </button>
                                    </div>
                                )
                            })}
                        </div>
                    </div>

                    <AnimatePresence mode="popLayout">
                        {selectedUEId && (
                            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }} className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800 overflow-hidden">
                                <div className="md:hidden p-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
                                    <button onClick={() => setSelectedUEId(null)} className="flex items-center gap-2 text-slate-600 dark:text-slate-300 text-sm font-medium px-2 py-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800">
                                        <ArrowLeft size={16} /> Retour
                                    </button>
                                </div>

                                <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900">
                                    <h2 className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-2">
                                        <BookOpen size={18} />
                                        <span className="truncate max-w-[150px]">{selectedUE?.name}</span>
                                    </h2>
                                    <button onClick={() => setIsAddingSubject(true)} className="p-1.5 hover:bg-indigo-100 dark:hover:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 rounded-lg transition-colors">
                                        <Plus size={18} />
                                    </button>
                                </div>

                                {isAddingSubject && (
                                    <form onSubmit={handleAddSubject} className="p-3 border-b border-slate-100 dark:border-slate-800 bg-indigo-50/30 dark:bg-indigo-900/10">
                                        <input autoFocus type="text" placeholder="Nom de la matière" className="w-full px-3 py-2 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20" value={newSubjectName} onChange={(e) => setNewSubjectName(e.target.value)} />
                                        <div className="flex justify-end gap-2 mt-2">
                                            <button type="button" onClick={() => setIsAddingSubject(false)} className="text-xs text-slate-500 hover:text-slate-700 px-2 py-1">Annuler</button>
                                            <button type="submit" className="text-xs bg-indigo-600 text-white px-3 py-1 rounded-md hover:bg-indigo-700">Ajouter</button>
                                        </div>
                                    </form>
                                )}

                                <div className="max-h-[calc(100vh-200px)] md:max-h-[300px] overflow-y-auto">
                                    {currentSubjects.length === 0 && !isAddingSubject && <div className="p-8 text-center text-slate-400 text-sm">Aucune matière.</div>}
                                    {currentSubjects.map((subject) => {
                                        const subjChapters = data.chapters.filter(c => (c.subjectId || (c as any).subject_id) === subject.id);
                                        const progress = calculateProgress(subjChapters);

                                        return (
                                            <div key={subject.id} onClick={() => setSelectedSubjectId(subject.id)} className={`group flex flex-col p-4 md:p-3 cursor-pointer border-l-4 transition-all ${selectedSubjectId === subject.id ? 'bg-indigo-50 dark:bg-indigo-900/20 border-indigo-500' : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}>
                                                <div className="flex items-center justify-between">
                                                    <span className="font-medium text-sm truncate">{subject.name}</span>
                                                    {/* MODIFICATION ICI : Toujours visible sur mobile, hover sur PC */}
                                                    <button onClick={(e) => { e.stopPropagation(); if (confirm('Supprimer cette matière ?')) deleteSubject(subject.id); }} className="p-2 text-slate-400 hover:text-red-500 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                                                        <Trash2 size={16} />
                                                    </button>
                                                </div>
                                                <div className="mt-2 h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                                    <div className="h-full bg-indigo-500 rounded-full transition-all duration-500" style={{ width: `${progress}%` }} />
                                                </div>
                                            </div>
                                        )
                                    })}
                                </div>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>

                <div className={`md:col-span-8 ${selectedSubjectId ? 'block' : 'hidden md:block'}`}>
                    {selectedSubjectId ? (
                        <motion.div initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800 min-h-[calc(100vh-140px)] md:min-h-[500px] flex flex-col">

                            <div className="md:hidden p-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
                                <button onClick={() => setSelectedSubjectId(null)} className="flex items-center gap-2 text-slate-600 dark:text-slate-300 text-sm font-medium px-2 py-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800">
                                    <ArrowLeft size={16} /> Retour aux matières
                                </button>
                            </div>

                            <div className="p-4 md:p-6 border-b border-slate-100 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
                                <div>
                                    <h2 className="text-xl md:text-2xl font-bold text-slate-800 dark:text-white">{selectedSubject?.name}</h2>
                                    <div className="mt-2 flex items-center gap-3">
                                        <span className="text-sm text-slate-500 dark:text-slate-400">{currentChapters.length} chapitres</span>
                                        <span className="text-sm font-medium text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-900/30 px-2 py-0.5 rounded-full">
                                            Avancement : {calculateProgress(currentChapters)}%
                                        </span>
                                    </div>
                                </div>
                                <button onClick={() => setIsAddingChapter(true)} className="flex items-center justify-center gap-2 bg-slate-900 dark:bg-emerald-600 text-white px-4 py-3 md:py-2 rounded-xl md:rounded-lg hover:bg-slate-800 dark:hover:bg-emerald-700 transition-colors w-full md:w-auto">
                                    <Plus size={18} /> <span>Nouveau Chapitre</span>
                                </button>
                            </div>

                            <div className="px-4 md:px-6 pt-4 flex items-center gap-3">
                                <Filter size={18} className="text-slate-400" />
                                <select
                                    value={statusFilter}
                                    onChange={(e) => setStatusFilter(e.target.value as Status | 'Tous')}
                                    className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                                >
                                    <option value="Tous">Voir tous les statuts</option>
                                    {STATUS_STEPS.map(status => (
                                        <option key={status} value={status}>{status}</option>
                                    ))}
                                </select>
                            </div>

                            <div className="p-4 md:p-6 flex-1 bg-slate-50/30 dark:bg-slate-900/50 overflow-y-auto">
                                {isAddingChapter && (
                                    <form onSubmit={handleAddChapter} className="mb-6 bg-white dark:bg-slate-800 p-4 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700">
                                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Titre du chapitre</label>
                                        <div className="flex flex-col sm:flex-row gap-3">
                                            <input autoFocus type="text" placeholder="Ex: Anatomie du crâne" className="flex-1 px-4 py-3 md:py-2 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-500/20" value={newChapterName} onChange={(e) => setNewChapterName(e.target.value)} />
                                            <div className="flex gap-2">
                                                <button type="submit" className="bg-emerald-600 text-white px-4 py-2 rounded-lg hover:bg-emerald-700 font-medium text-sm">Enregistrer</button>
                                                <button type="button" onClick={() => setIsAddingChapter(false)} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-sm">Annuler</button>
                                            </div>
                                        </div>
                                    </form>
                                )}

                                <div className="space-y-4">
                                    {filteredChapters.length === 0 && !isAddingChapter && (
                                        <div className="text-center py-10 text-slate-400">
                                            {statusFilter === 'Tous' ? "Aucun chapitre dans cette matière." : "Aucun chapitre ne correspond à ce filtre."}
                                        </div>
                                    )}
                                    {filteredChapters.map((chapter) => (
                                        <motion.div layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} key={chapter.id} className="bg-white dark:bg-slate-800 p-4 rounded-xl shadow-sm border border-slate-100 dark:border-slate-700 hover:shadow-md transition-shadow">
                                            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                                                <div className="flex-1 min-w-0">
                                                    <h3 className="font-semibold text-lg text-slate-800 dark:text-slate-100 truncate pr-2">{chapter.name}</h3>
                                                </div>
                                                <div className="flex items-center justify-between gap-4 shrink-0 overflow-x-auto pb-2 xl:pb-0 no-scrollbar">
                                                    <StatusTracker currentStatus={chapter.status} onStatusChange={(status) => updateChapterStatus(chapter.id, status)} />
                                                    <button onClick={() => { if (confirm('Supprimer ce chapitre ?')) deleteChapter(chapter.id); }} className="p-2 text-slate-300 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg">
                                                        <Trash2 size={18} />
                                                    </button>
                                                </div>
                                            </div>
                                        </motion.div>
                                    ))}
                                </div>
                            </div>
                        </motion.div>
                    ) : (
                        <div className="hidden md:flex h-full flex-col items-center justify-center text-slate-400 bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 border-dashed p-12">
                            <ChevronRight size={32} className="mb-4 opacity-50" />
                            <p className="text-lg font-medium text-slate-600 dark:text-slate-400">Sélectionnez une matière</p>
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
}

function getRandomColor() {
    const colors = ['bg-red-500', 'bg-blue-500', 'bg-green-500', 'bg-purple-500', 'bg-orange-500', 'bg-pink-500', 'bg-teal-500'];
    return colors[Math.floor(Math.random() * colors.length)];
}