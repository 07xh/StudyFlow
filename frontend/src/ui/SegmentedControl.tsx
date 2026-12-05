import {useEffect,useRef,useState} from "react";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export interface SegmentedControlProps<T extends string> {
  ariaLabel: string;
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
}

/** Apple-style Segmented Control with spring sliding pill indicator. */
export function SegmentedControl<T extends string>({
  ariaLabel,
  options,
  value,
  onChange
}: SegmentedControlProps<T>) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pill, setPill] = useState<{left: number; width: number} | null>(null);

  useEffect(() => {
    const btn = btnRefs.current[value];
    if (!btn || typeof btn.offsetLeft !== "number" || typeof btn.offsetWidth !== "number") return;
    if (btn.offsetWidth > 0) setPill({left: btn.offsetLeft, width: btn.offsetWidth});
  }, [value, options]);

  return (
    <div ref={wrapRef} className="sf-v2-segment" role="group" aria-label={ariaLabel}>
      {pill && (
        <span
          className="sf-v2-segment-pill"
          aria-hidden="true"
          style={{width: pill.width, transform: `translateX(${pill.left}px)`}}
        />
      )}
      {options.map(option => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            ref={el => { btnRefs.current[option.value] = el; }}
            type="button"
            className={`sf-v2-segment-btn${active ? " is-active" : ""}`}
            aria-pressed={active}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
