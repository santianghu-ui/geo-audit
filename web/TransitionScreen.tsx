import { useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';

export interface TransitionStageConfig {
  title: string;
  subtitle: string;
  milestones: string[];
}

interface TransitionScreenProps {
  config: TransitionStageConfig;
}

export function TransitionScreen({ config }: TransitionScreenProps) {
  const [completedIndex, setCompletedIndex] = useState(0);
  const [progress, setProgress] = useState(12);

  useEffect(() => {
    setCompletedIndex(0);
    setProgress(12);

    const total = Math.max(1, config.milestones.length);
    const stepMs = Math.max(480, Math.floor(2200 / total));

    const timer = window.setInterval(() => {
      setCompletedIndex((prev) => {
        const next = Math.min(total - 1, prev + 1);
        setProgress(Math.min(94, Math.round(((next + 1) / total) * 90) + 6));
        return next;
      });
    }, stepMs);

    return () => window.clearInterval(timer);
  }, [config]);

  return (
    <div className="mx-auto flex min-h-[54vh] max-w-xl items-center justify-center py-10">
      <div className="apple-card w-full p-8 sm:p-10">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0071E3]/[0.09] text-[#0071E3]">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
          <h2 className="text-[22px] font-semibold tracking-[-0.025em] text-[#1D1D1F]">
            {config.title}
          </h2>
          <p className="mt-1.5 max-w-md text-[14px] leading-relaxed text-[#6E6E73]">
            {config.subtitle}
          </p>
        </div>

        {/* Smooth Apple progress track */}
        <div className="mb-6 h-1.5 w-full overflow-hidden rounded-full bg-[#E8E8ED]">
          <div
            className="h-full rounded-full bg-[#0071E3] transition-all duration-500 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>

        {/* Live milestones checklist */}
        <ul className="space-y-3">
          {config.milestones.map((label, idx) => {
            const isDone = idx < completedIndex;
            const isActive = idx === completedIndex;
            return (
              <li
                key={label}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13px] transition-all duration-300 ${
                  isActive
                    ? 'bg-[#F5F5F7] font-medium text-[#1D1D1F]'
                    : isDone
                      ? 'text-[#424245]'
                      : 'text-[#AEAEB2]'
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition-colors ${
                    isDone
                      ? 'bg-[#34C759] text-white'
                      : isActive
                        ? 'bg-[#0071E3]/15 text-[#0071E3]'
                        : 'bg-[#E8E8ED] text-transparent'
                  }`}
                >
                  {isDone ? (
                    <Check className="h-3 w-3 stroke-[3]" />
                  ) : isActive ? (
                    <span className="h-2 w-2 animate-pulse rounded-full bg-[#0071E3]" />
                  ) : null}
                </span>
                <span>{label}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
