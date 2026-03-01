export type Status = 'Non débuté' | 'Lu' | 'Révisé 1x' | 'Révisé 2x' | 'Révisé 3x' | 'Révisé 4x';

export const STATUS_STEPS: Status[] = [
    'Non débuté',
    'Lu',
    'Révisé 1x',
    'Révisé 2x',
    'Révisé 3x',
    'Révisé 4x',
];

export interface Chapter {
    id: string;
    name: string;
    status: Status;
    subjectId: string;
    createdAt: number;
}

export interface Subject {
    id: string;
    name: string;
    ueId: string;
}

export interface UE {
    id: string;
    name: string;
    color: string;
}

export interface AppData {
    ues: UE[];
    subjects: Subject[];
    chapters: Chapter[];
}