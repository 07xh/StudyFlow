export type CourseParameterPreset=Readonly<{id:string;label:string;description:string;disabled?:boolean}>;

export function CourseParameterPresets({presets,activeId,onSelect,disabled=false,description}:{
  presets:readonly CourseParameterPreset[];
  activeId:string|null;
  onSelect:(id:string)=>void;
  disabled?:boolean;
  description:string;
}){
  return <div className="sf-course-setting-row is-stacked sf-course-quick-presets">
    <div className="sf-course-setting-copy">
      <strong>场景预设</strong>
      <small>{description}</small>
    </div>
    <div className="sf-course-setting-segment" role="group" aria-label="参数快捷预设">
      {presets.map(preset=><button key={preset.id} type="button"
        aria-pressed={activeId===preset.id} title={preset.description} disabled={disabled||preset.disabled===true}
        onClick={()=>onSelect(preset.id)}>{preset.label}</button>)}
    </div>
  </div>;
}
