export const css = `
.stage canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; user-select: none; -webkit-user-select: none; }
.stage .site-canvas { bottom: auto; height: calc(100% - var(--strip)); }
.stage .todo {
  position: absolute; left: 24px; bottom: calc(var(--strip) + 24px); width: 236px;
  padding: 14px 16px; pointer-events: none;
  background: #fff; color: #333; border-radius: 6px; box-shadow: 0 2px 4px #0b06331f, 0 12px 40px #0b063340;
  font: 13px/1.3 'SFMono-Regular', Consolas, Menlo, Courier, monospace;
  transition: translate .5s cubic-bezier(.6,0,.8,.2);
}
.stage .todo[data-away] { translate: calc(-100% - 60px); }
.stage .todo b { font-weight: 400; }
.stage .todo ol { list-style: none; margin: 10px 0; padding: 0; height: calc(var(--rows) * 23px); }
.stage .todo li { display: flex; align-items: center; gap: 9px; height: 23px; white-space: nowrap; overflow: hidden; }
.stage .todo li[hidden] { display: none; }
.stage .todo li::before {
  content: ''; flex: none; width: 13px; height: 13px; border: 1.5px solid #777; border-radius: 3px; background: center / 10px no-repeat;
}
.stage .todo li[data-done] { color: #777; }
.stage .todo li[data-done]::before {
  border-color: #333; background-color: #333;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 10'%3E%3Cpath d='M1.5 5.5 4 8l4.5-6' fill='none' stroke='%23fff' stroke-width='2'/%3E%3C/svg%3E");
}
.stage .todo p { margin: 0; color: #777; font-size: 12px; font-variant-numeric: tabular-nums; }
.stage .nobody { position: absolute; left: 0; top: 0; pointer-events: none; will-change: transform; }
.stage .nobody svg { display: block; width: 22px; height: 24px; filter: drop-shadow(0 1px 2px #0005); }
.stage .nobody span {
  position: absolute; left: 15px; top: 20px; padding: 3px 8px 4px; border-radius: 3px 10px 10px;
  background: var(--ink); color: #fff; font: 600 13px/1.2 var(--sans);
}
.stage .line {
  appearance: none; border: 0; cursor: pointer;
  position: absolute; left: 64%; bottom: calc(var(--strip) + 60px); margin: 0; padding: .35em .7em;
  background: #fff; color: #333; border-radius: 3px; box-shadow: 0 6px 30px #0b063326; white-space: nowrap;
  font: 16px/1.45 'SFMono-Regular', Consolas, Menlo, Courier, monospace;
  transition: opacity .25s;
}
.stage .line:empty { opacity: 0; pointer-events: none; }
.stage .line:hover { background: #f5f5f5; }
.stage .mute {
  position: absolute; right: 200px; top: 12px; width: 44px; height: 44px; padding: 11px;
  border: 0; border-radius: 3px; background: #f5f5f5; color: #333; cursor: pointer;
}
.stage .mute svg { display: block; width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.stage .mute[aria-pressed='true'] .waves, .stage .mute:not([aria-pressed='true']) .off { display: none; }
@media (max-width: 699px) {
  .stage .line { left: 50%; bottom: calc(var(--strip) + 68px); translate: -50%; }
  .stage .mute { right: 12px; top: auto; bottom: calc(var(--strip) + 12px); transition: translate .5s cubic-bezier(.6,0,.2,1); }
  .stage .todo[data-away] ~ .mute { translate: 0 -64px; }
  .stage .todo {
    left: 12px; right: 68px; bottom: calc(var(--strip) + 12px); width: auto; height: 44px; padding: 0 12px;
    display: flex; align-items: center; gap: 10px;
  }
  .stage .todo[hidden], .stage .todo b { display: none; }
  .stage .todo ol { flex: 1; min-width: 0; margin: 0; }
  .stage .todo p { flex: none; }
}
`;
