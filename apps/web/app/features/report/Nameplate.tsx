const titles={daily:["每日","简报"],weekly:["项目","周报"],monthly:["资讯","月报"],archive:["简报","归档"]} as const;
export function Nameplate({which,className=""}:{which:keyof typeof titles;className?:string}){
 const [first,last]=titles[which];return <svg viewBox="0 0 230 70" className={className} aria-hidden="true" focusable="false"><text x="0" y="55" fontFamily="Microsoft YaHei, sans-serif" fontWeight="800" fontSize="53" className="fill-accent">{first}</text><text x="112" y="55" fontFamily="Microsoft YaHei, sans-serif" fontWeight="800" fontSize="53" className="fill-ink">{last}</text></svg>
}
