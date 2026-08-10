import { CircleDollarSign, EyeOff, Repeat2, Route } from "lucide-react";
import { Reveal } from "../components/ui/Reveal";
import { SectionIntro } from "../components/ui/SectionIntro";

const problems = [[EyeOff,"Buried signals","The moment someone stopped following is inside the transcript, unread."],[Route,"No shared ownership","Sessions end without anyone owning the unresolved item."],[Repeat2,"Blind repetition","The same misunderstanding returns in the next session."],[CircleDollarSign,"Unprovable spend","You cannot defend a budget with attendance data."]] as const;
export function Problem(){return <section className="section problem" id="problem"><SectionIntro eyebrow="The problem" title="Completion is not comprehension." copy="Recordings, transcripts and AI summaries tell you what was said. None of them tell you whether it was absorbed — or whether it changed anything afterwards."/><div className="problem-grid">{problems.map(([Icon,title,text],index)=><Reveal key={title} className="problem-card" delay={index*60}><span><Icon size={19}/></span><h3>{title}</h3><p>{text}</p></Reveal>)}</div></section>}
