export const dockEdgeCSS=(scope,night)=>`${scope} [data-dock-glass]::after{
 content:"";position:absolute;inset:0;pointer-events:none;border-radius:inherit;corner-shape:round;opacity:var(--shine);
 --glint:#fff;--rim:#ffffffdb;--side:#6897c442;--foot:#1f3d6457;
 background:radial-gradient(ellipse 19% 65% at 5% 8%,var(--glint),transparent),
 radial-gradient(ellipse 19% 65% at 95% 92%,var(--glint),transparent),
 linear-gradient(106deg,transparent 14%,var(--rim) 26%,transparent 47%),
 linear-gradient(var(--rim),var(--side) 55%,var(--foot));
 -webkit-mask:var(--spt-glass-rim,none) center / 100% 100% no-repeat;
 mask:var(--spt-glass-rim,none) center / 100% 100% no-repeat
}
${night} [data-dock-glass]::after{--glint:#f5fbffcc;--rim:#e5efff66;--side:#a5c1e724;--foot:#b0c8ea3b}
`
