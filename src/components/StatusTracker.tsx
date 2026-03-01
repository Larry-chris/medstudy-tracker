import { type Status, STATUS_STEPS } from '../types';
import { Check, Circle } from 'lucide-react';
import { motion } from 'motion/react';

interface StatusTrackerProps {
    currentStatus: Status;
    onStatusChange: (status: Status) => void;
}

export function StatusTracker({ currentStatus, onStatusChange }: StatusTrackerProps) {
    const currentIndex = STATUS_STEPS.indexOf(currentStatus);

    return (
        <div className="flex items-center gap-1 w-full max-w-md overflow-x-auto py-2">
            {STATUS_STEPS.map((step, index) => {
                if (step === 'Non débuté') return null;

                const isActive = index <= currentIndex;
                const isCurrent = index === currentIndex;

                return (
                    <button
                        key={step}
                        onClick={() => {
                            if (index === 1 && isCurrent) {
                                onStatusChange('Non débuté');
                            } else {
                                onStatusChange(step);
                            }
                        }}
                        className={`
              flex-1 min-w-[60px] flex flex-col items-center gap-1 group
              transition-all duration-200
            `}
                        title={isCurrent && index === 1 ? "Cliquer pour réinitialiser" : ""}
                    >
                        <div className="relative flex items-center justify-center">
                            {index > 1 && (
                                <div
                                    className={`absolute right-[50%] top-1/2 -translate-y-1/2 w-full h-0.5 -z-10 
                  ${index <= currentIndex ? 'bg-emerald-500' : 'bg-gray-200'}`}
                                    style={{ width: '200%', right: '50%' }}
                                />
                            )}

                            <motion.div
                                initial={false}
                                animate={{
                                    scale: isCurrent ? 1.1 : 1,
                                    backgroundColor: isActive ? (isCurrent ? '#10b981' : '#34d399') : '#e5e7eb',
                                }}
                                className={`
                  w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold
                  ${isActive ? 'text-white' : 'text-gray-400'}
                `}
                            >
                                {isActive ? <Check size={14} /> : <Circle size={14} />}
                            </motion.div>
                        </div>
                        <span className={`text-[10px] font-medium ${isCurrent ? 'text-emerald-700' : 'text-gray-500'}`}>
                            {step}
                        </span>
                    </button>
                );
            })}
        </div>
    );
}