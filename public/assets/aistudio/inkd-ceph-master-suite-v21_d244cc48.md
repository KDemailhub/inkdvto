<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5.0" />
<title>inKD CCA v21 — Ceph Master Suite &amp; VTO · Dr. Kartik Dholakia</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600;700&family=IBM+Plex+Sans:wght@400;500;600&display=swap" rel="stylesheet">
<style>
  :root{
    --bg:#eef3f8; --surface:#fff; --surface-2:#f7fafc; --border:#d8e1ea;
    --text:#162534; --muted:#5d7286; --primary:#0b6aa8; --primary-2:#114d74;
    --accent:#0f9d8a; --danger:#d64545; --ok:#2c9c5a; --warn:#c9791a;
    --shadow:0 10px 30px rgba(16,36,52,.08); --radius:14px;
    --skeletal:#f2c14e; --dental:#4fc3f7; --soft:#ff8fb1; --calib:#9be15d;
  }
  *{box-sizing:border-box}
  html,body{margin:0}
  body{
    font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;
    background:var(--bg); color:var(--text); -webkit-text-size-adjust:100%;
  }
  header{
    background:linear-gradient(135deg,#11324a,#1d5b85); color:#fff; padding:12px 16px;
    display:grid; grid-template-columns:auto minmax(0,1fr) auto; align-items:center; gap:12px;
    position:sticky; top:0; z-index:40; box-shadow:0 8px 22px rgba(0,0,0,.12);
  }
  header .logo{width:40px;height:40px;flex:0 0 auto}
  header h1{margin:0;font-size:1.05rem;letter-spacing:-.02em;line-height:1.2}
  header h1 small{display:block;font-weight:400;font-size:.72rem;opacity:.8}
  .standalone-badge{
    font-size:.72rem;padding:6px 10px;border-radius:999px;white-space:nowrap;
    border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.12);color:#fff;
  }
  .container{display:flex;align-items:flex-start;gap:0}
  .left-panel{flex:1;min-width:0;padding:14px}
  .right-panel{
    width:430px;flex:0 0 430px;background:var(--surface);border-left:1px solid var(--border);
    padding:14px;box-shadow:-4px 0 24px rgba(17,42,60,.05);
    position:sticky;top:64px;max-height:calc(100vh - 64px);overflow-y:auto;
  }
  .card,.patient-info,.controls,.section{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);box-shadow:var(--shadow)}
  .patient-info,.controls,.section{margin-bottom:12px;padding:12px}
  .patient-info h3,.section h3{margin:0 0 10px;font-size:.98rem;display:flex;align-items:center;justify-content:space-between;gap:8px}
  /* accordion: one stage open at a time so the sidebar never becomes a long scroll */
  .section.acc>h3{cursor:pointer;user-select:none;margin-bottom:0}
  .section.acc>h3::after{content:'⌄';font-size:1rem;opacity:.6;transition:transform .18s ease;margin-left:auto}
  .section.acc.open>h3{margin-bottom:10px}
  .section.acc.open>h3::after{transform:rotate(180deg)}
  .section.acc>.acc-body{display:none}
  .section.acc.open>.acc-body{display:block}
  .section.acc>h3 .stage-flag{font-size:.68rem;font-weight:600;padding:2px 7px;border-radius:999px;background:var(--border);color:var(--muted)}
  .section.acc>h3 .stage-flag.done{background:rgba(45,170,110,.18);color:#2daa6e}
  .patient-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  input,select,button,textarea{font:inherit}
  input[type=text],input[type=number],input[type=file],select{
    width:100%;padding:9px 11px;border-radius:10px;border:1px solid var(--border);background:#fff;color:var(--text)
  }
  input:focus,select:focus{outline:2px solid rgba(11,106,168,.2);border-color:var(--primary)}
  .btn{border:none;border-radius:10px;padding:10px 12px;background:var(--primary);color:#fff;cursor:pointer;transition:.18s ease;font-weight:600}
  .btn:hover{background:var(--primary-2)}
  .btn.secondary{background:#eef5fb;color:var(--primary-2);border:1px solid #cfe1f0}
  .btn.secondary:hover{background:#e3eff8}
  .btn.success{background:var(--ok)} .btn.warning{background:var(--warn)} .btn.ghost{background:transparent;color:var(--primary-2);border:1px solid var(--border)}
  .btn[disabled]{opacity:.55;cursor:not-allowed}
  .stack{display:grid;gap:9px}
  .button-row{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  .button-row-3{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
  .tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;background:#e7eef5;padding:5px;border-radius:12px;margin-bottom:12px;position:sticky;top:0;z-index:5}
  .tabs button{border:none;background:transparent;padding:9px 6px;border-radius:9px;font-weight:600;color:var(--muted);cursor:pointer;font-size:.86rem}
  .tabs button[aria-selected=true]{background:#fff;color:var(--primary-2);box-shadow:0 2px 8px rgba(16,36,52,.1)}
  .tabpanel[hidden]{display:none}
  .viewer-wrap{position:relative;background:#dde6ef;border:1px solid #c9d5e0;border-radius:16px;padding:10px;box-shadow:var(--shadow)}
  .viewer-meta{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:8px;color:var(--muted);font-size:.8rem;flex-wrap:wrap}
  #cephSvg{width:100%;height:auto;display:block;background:#0d1319;border:1px solid #bcc9d6;border-radius:12px;cursor:crosshair;touch-action:none;user-select:none}
  .lm-halo{fill:rgba(255,255,255,.10);stroke:rgba(255,255,255,.85);stroke-width:.8;pointer-events:none}
  .lm-core{stroke:#0d1319;stroke-width:.6;cursor:grab}
  .lm-hit{fill:transparent;cursor:grab}
  .lm-tick{stroke:rgba(255,255,255,.9);stroke-width:.7;pointer-events:none}
  .lm-label{font-weight:700;paint-order:stroke;stroke:rgba(6,14,20,.85);stroke-linejoin:round;pointer-events:none}
  .lm-group.selected .lm-halo{stroke:#ffe066;stroke-width:1.4;fill:rgba(255,224,102,.14)}
  .trace-line{fill:none;stroke-linecap:round}
  .trace-arc{fill:none;stroke-width:1.1}
  .trace-label{font-size:9px;font-weight:600;paint-order:stroke;stroke:rgba(6,14,20,.8);stroke-width:2.2;stroke-linejoin:round}
  #lmTooltip{
    position:absolute;pointer-events:none;z-index:30;max-width:250px;background:#0f2536;color:#fff;
    padding:8px 10px;border-radius:9px;font-size:.75rem;line-height:1.4;box-shadow:0 10px 24px rgba(0,0,0,.25);
    opacity:0;transition:opacity .12s ease;
  }
  #lmTooltip strong{display:block;font-size:.82rem;margin-bottom:2px}
  .landmark-status{border:1px solid var(--border);border-radius:12px;max-height:300px;overflow-y:auto;background:var(--surface-2)}
  .lm-row{display:grid;grid-template-columns:44px minmax(0,1fr) auto;gap:8px;align-items:center;padding:7px 9px;border-bottom:1px solid #e7eef5;cursor:pointer;font-size:.86rem}
  .lm-row:last-child{border-bottom:none}
  .lm-row .abbr{font-weight:700;color:var(--primary-2)}
  .lm-row .nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .lm-row .st{font-size:.74rem;font-weight:700}
  .lm-row.placed .st{color:var(--ok)} .lm-row.missing .st{color:var(--danger)}
  .lm-row.optional .st{color:var(--muted)}
  .lm-row.active{background:#ebf5fd;box-shadow:inset 3px 0 0 var(--primary)}
  .grouphead{padding:7px 9px;background:#eaf1f8;font-size:.74rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);position:sticky;top:0}
  .help-icon{position:relative;display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:50%;background:#e9f3fb;color:var(--primary);font-size:12px;cursor:help;flex:0 0 auto}
  .help-tooltip{
    visibility:hidden;opacity:0;transition:.18s ease;position:absolute;z-index:25;width:290px;right:0;bottom:135%;
    background:#173246;color:#fff;padding:10px 12px;border-radius:10px;font-size:.74rem;line-height:1.45;
    box-shadow:0 12px 26px rgba(0,0,0,.18);text-align:left;pointer-events:none
  }
  .help-icon:hover .help-tooltip{visibility:visible;opacity:1}
  .mini-note,#calibInfo{font-size:.8rem;color:var(--muted);line-height:1.45}
  .chip{display:inline-flex;align-items:center;gap:6px;font-size:.74rem;padding:4px 9px;border-radius:999px;background:#eef4f9;border:1px solid var(--border);color:var(--muted)}
  .chip.ok{background:#e7f6ee;border-color:#bfe6ce;color:#1f7a48}
  .chip.warn{background:#fdf1e2;border-color:#f0d5ae;color:#95591a}
  .toggle-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px 10px}
  .toggle{display:flex;align-items:center;gap:7px;font-size:.82rem;cursor:pointer}
  .toggle input{width:auto}
  .swatch{width:11px;height:11px;border-radius:3px;flex:0 0 auto;border:1px solid rgba(0,0,0,.15)}
  .progressbar{height:7px;border-radius:99px;background:#e3ebf3;overflow:hidden}
  .progressbar i{display:block;height:100%;background:linear-gradient(90deg,var(--accent),var(--primary));transition:width .2s ease}
  .report table{width:100%;table-layout:fixed;border-collapse:collapse;margin:8px 0 16px;font-size:.82rem;overflow-wrap:anywhere}
  .report th,.report td{border:1px solid #dbe5ee;padding:6px 7px;vertical-align:top;text-align:left}
  .report th{background:#f2f7fb;font-weight:600}
  .report h3{margin:16px 0 4px;font-size:.95rem}
  .report h4{margin:12px 0 2px;font-size:.86rem;color:var(--primary-2)}
  .report .sub{font-size:.74rem;color:var(--muted)}
  .v-low{color:#1a6fb0;font-weight:700}
  .v-high{color:#b5451c;font-weight:700}
  .v-norm{color:#1f7a48;font-weight:700}
  .v-na{color:#8fa1b1}
  .summary-list{margin:6px 0 0;padding-left:18px;font-size:.86rem;line-height:1.55}
  .disclaimer{font-size:.76rem;color:var(--muted);margin-top:10px;border-top:1px solid var(--border);padding-top:9px;line-height:1.5}
  .kbd{padding:2px 6px;border-radius:6px;background:#edf3f8;border:1px solid #d6e1eb;font-size:.72rem}
  .floatbar{display:none}
  @media (max-width:900px){
    .container{flex-direction:column}
    .right-panel{width:100%;flex:1 1 auto;border-left:none;border-top:1px solid var(--border);position:static;max-height:none}
    .left-panel{padding:10px;position:sticky;top:56px;z-index:10;background:var(--bg)}
  }
  @media (max-width:640px){
    header{padding:10px 12px} header .logo{width:32px;height:32px} header h1{font-size:.92rem}
    .standalone-badge{display:none}
    .patient-grid{grid-template-columns:1fr 1fr}
    .button-row-3{grid-template-columns:1fr 1fr}
    .toggle-grid{grid-template-columns:1fr}
    .left-panel{position:static}
    .viewer-wrap{padding:6px;border-radius:12px}
    .report table{font-size:.74rem}
    .report th,.report td{padding:4px 5px}
    /* Analysis-source column is redundant on phones: hide to give text room */
    .report table th:nth-child(2),.report table td:nth-child(2){display:none}
    .report table th:nth-child(1){width:34% !important}
    .report table th:nth-child(3){width:20% !important}
    .report table th:nth-child(4){width:18% !important}
  }
  /* Print / PDF */
  #printRoot{display:none}
  @media print{
    @page{size:A4;margin:12mm}
    body{background:#fff}
    header,.container,.floatbar{display:none !important}
    #printRoot{display:block}
    #printRoot .p-head{display:flex;align-items:center;gap:12px;border-bottom:2px solid #11324a;padding-bottom:8px;margin-bottom:10px}
    #printRoot h1{font-size:16pt;margin:0}
    #printRoot .p-meta{font-size:9pt;color:#43596c}
    #printRoot img,#printRoot svg{max-width:100%;height:auto}
    #printRoot table{page-break-inside:auto}
    #printRoot tr{page-break-inside:avoid}
    #printRoot h3{page-break-after:avoid}
    .report table{font-size:8.5pt}
  }
  /* ================= v3 — branding, plotting safety, VTO, responsive ================= */
  :root{
    --brand:#4a90e8; --brand-dark:#2d6cba; --brand-soft:#eaf2fd;
    --primary:#2d6cba; --primary-2:#1d4f8c;
  }
  header{background:linear-gradient(135deg,#14304d,#2d6cba)}
  header .brandmark{height:34px;width:auto;flex:0 0 auto}
  header .byline{display:block;font-weight:400;font-size:.72rem;opacity:.85}
  .tabs{grid-template-columns:repeat(4,1fr)}
  .tabs button[aria-selected=true]{color:var(--brand-dark)}

  /* ---- placement-safe markers: halos never steal a click unless editing ---- */
  .lm-halo,.lm-core,.lm-tick,.lm-label{pointer-events:none}
  .lm-hit{pointer-events:none;fill:transparent}
  body.edit-mode .lm-hit{pointer-events:auto;cursor:move}
  body.edit-mode #cephSvg{cursor:move}
  .lm-group.armed .lm-halo{stroke:#7dffb0;stroke-width:1.8;fill:rgba(125,255,176,.18)}
  .lm-group.armed{animation:lmpulse .9s ease-in-out infinite}
  @keyframes lmpulse{0%,100%{opacity:1}50%{opacity:.45}}

  .hintbar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:8px;font-size:.74rem;color:var(--muted)}
  .hintbar .kbd{white-space:nowrap}
  .modechip{font-size:.72rem;padding:4px 9px;border-radius:999px;background:var(--brand-soft);border:1px solid #cfe1f7;color:var(--brand-dark);font-weight:600}
  .modechip.draw{background:#fff3d8;border-color:#f0d5ae;color:#8a5a12}

  /* ---- viewer zoom cluster ---- */
  .zoomdock{position:absolute;right:18px;bottom:104px;display:grid;gap:6px;z-index:12}
  .zoomdock button{width:38px;height:38px;border-radius:11px;border:1px solid rgba(255,255,255,.25);
    background:rgba(12,26,38,.72);color:#fff;font-size:1rem;font-weight:700;cursor:pointer;backdrop-filter:blur(4px)}
  .zoomdock button:active{background:rgba(12,26,38,.92)}

  /* ---- VTO ---- */
  .vto-region{border:1px solid var(--border);border-radius:12px;padding:9px;margin-bottom:9px;background:var(--surface-2)}
  .vto-region header{all:unset;display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px}
  .vto-region .rname{font-weight:700;font-size:.86rem;color:var(--primary-2)}
  .vto-region .rrow{display:grid;grid-template-columns:64px minmax(0,1fr) 62px;gap:7px;align-items:center;font-size:.78rem;margin-top:5px}
  .vto-region .rrow input[type=range]{width:100%}
  .vto-region .rrow input[type=number]{padding:5px 6px;border-radius:8px;border:1px solid var(--border);width:100%}
  .vto-region .xbtn{border:none;background:#fdeaea;color:#b03636;border-radius:8px;padding:4px 9px;cursor:pointer;font-size:.74rem;font-weight:600}
  .ratio-table{width:100%;border-collapse:collapse;font-size:.76rem}
  .ratio-table th,.ratio-table td{border:1px solid var(--border);padding:4px 5px;text-align:left}
  .ratio-table input{width:100%;padding:3px 5px;border:1px solid var(--border);border-radius:6px;font-size:.76rem}
  .warnbox{border:1px solid #f0d5ae;background:#fdf6ea;color:#8a5a12;border-radius:10px;padding:8px 10px;font-size:.78rem;line-height:1.45;margin-top:8px}
  .warnbox:empty{display:none}
  textarea{width:100%;min-height:84px;padding:9px 11px;border-radius:10px;border:1px solid var(--border);resize:vertical}
  .vto-ghost{fill:none;stroke:#ffb020;stroke-dasharray:5 4;opacity:.85}
  .vto-pred{fill:none;stroke:#2fe3c6;stroke-linejoin:round;stroke-linecap:round}
  .soft-node{fill:#ffd166;stroke:#0d1319;stroke-width:.5;cursor:grab}
  .soft-node.sel{fill:#fff3c4}
  .soft-handle{cursor:grab}
  body.lm-locked #markerLayer{pointer-events:none}
  .region-poly{fill:rgba(125,255,176,.10);stroke:#7dffb0;stroke-dasharray:4 3}
  .region-draft{fill:rgba(255,209,102,.12);stroke:#ffd166;stroke-dasharray:4 3}

  /* ---- mobile bottom sheet ---- */
  .sheet-handle{display:none}
  @media (max-width:900px){
    .container{flex-direction:column}
    .left-panel{padding:8px;position:static}
    .right-panel{
      position:fixed;left:0;right:0;bottom:0;width:100%;max-height:78vh;z-index:60;
      border-left:none;border-top:1px solid var(--border);border-radius:18px 18px 0 0;
      box-shadow:0 -12px 30px rgba(17,42,60,.18);overflow-y:auto;padding:0 12px 16px;
      transform:translateY(calc(100% - 96px));transition:transform .25s ease;
    }
    body.sheet-open .right-panel{transform:translateY(0)}
    .sheet-handle{
      display:flex;align-items:center;justify-content:center;gap:10px;position:sticky;top:0;z-index:8;
      background:var(--surface);padding:10px 0 8px;cursor:pointer;border-radius:18px 18px 0 0;
    }
    .sheet-handle i{display:block;width:44px;height:5px;border-radius:99px;background:#c7d5e2}
    .sheet-handle span{font-size:.78rem;font-weight:600;color:var(--muted)}
    body{padding-bottom:96px}
    .tabs button{padding:11px 4px;font-size:.8rem}
    .lm-row{padding:11px 9px}
    .btn{padding:12px 12px}
  }

  /* ================= v4 — declutter, smooth regions, navigation ================= */
  #markerLayer.dim .lm-group{opacity:.10;transition:opacity .12s ease}
  #markerLayer.dim .lm-group.reveal,#markerLayer.dim .lm-group.selected,#markerLayer.dim .lm-group.armed{opacity:1}
  /* --- v9 before / after colour language ---------------------------------
     original (pre-treatment) geometry  : amber-grey, thin
     post-VTO geometry                  : teal, solid, slightly heavier
     ghost of the original under a move : grey dashed
     predicted soft-tissue silhouette   : rose                                */
  .region-poly{fill:rgba(217,178,106,.06);stroke:#d9b26a;stroke-dasharray:none;stroke-linejoin:round}
  .region-outline{fill:rgba(217,178,106,.05);stroke:#d9b26a;stroke-linejoin:round;stroke-linecap:round}
  .region-new{fill:rgba(47,227,198,.07);stroke:#2fe3c6;stroke-linejoin:round;stroke-linecap:round}
  .region-orig{fill:none;stroke:#ffb020;stroke-dasharray:5 4;opacity:.8}
  .rg-handle{fill:#ffd166;stroke:#0d1319;cursor:grab}
  .rg-handle.hot{fill:#2fe3c6}
  .draft-start{fill:#ffd166;stroke:#0d1319}
  .draft-start.hot{fill:#2fe3c6;stroke:#eafff8}
  .delta-label{font-weight:700;paint-order:stroke;stroke:rgba(6,14,20,.85);stroke-linejoin:round;pointer-events:none}
  .legendbar{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;font-size:.7rem;color:var(--muted)}
  .legendbar span{display:inline-flex;align-items:center;gap:5px;background:#eef4f9;border:1px solid var(--border);
    border-radius:999px;padding:3px 9px}
  .legendbar i{display:block;width:16px;height:0;border-top-width:2.5px;border-top-style:solid}
  .stateswitch{display:flex;gap:4px;background:rgba(12,26,38,.66);border:1px solid rgba(255,255,255,.22);
    border-radius:999px;padding:3px}
  .stateswitch button{border:none;background:transparent;color:#dce9f4;border-radius:999px;padding:4px 10px;
    font-size:.7rem;font-weight:700;cursor:pointer}
  .stateswitch button[aria-pressed=true]{background:rgba(47,227,198,.22);color:#eafff8}
  .layerbar{
    position:absolute;left:18px;top:56px;display:flex;flex-wrap:wrap;gap:5px;z-index:12;max-width:70%;
  }
  .layerbar button{
    border:1px solid rgba(255,255,255,.22);background:rgba(12,26,38,.66);color:#dce9f4;border-radius:999px;
    padding:5px 10px;font-size:.71rem;font-weight:600;cursor:pointer;backdrop-filter:blur(4px)
  }
  .layerbar button[aria-pressed=true]{background:rgba(125,255,176,.20);border-color:rgba(125,255,176,.55);color:#eafff3}
  .layerbar .lbslide{display:flex;align-items:center;gap:6px;background:rgba(12,26,38,.66);border:1px solid rgba(255,255,255,.22);
    border-radius:999px;padding:3px 10px;color:#dce9f4;font-size:.68rem}
  .layerbar .lbslide input{width:74px}
  .keysbtn{border:1px solid var(--border);background:#fff;border-radius:8px;padding:3px 8px;font-size:.72rem;cursor:pointer;color:var(--primary-2);font-weight:600}
  .keyspop{
    position:absolute;left:18px;bottom:70px;z-index:20;background:#0f2536;color:#fff;border-radius:12px;padding:12px 14px;
    font-size:.74rem;line-height:1.7;box-shadow:0 14px 32px rgba(0,0,0,.32);max-width:330px;display:none
  }
  .keyspop.open{display:block}
  .keyspop b{color:#ffe066}
  body.pan-mode #cephSvg{cursor:grab}
  .restorebar{
    display:none;align-items:center;gap:10px;flex-wrap:wrap;background:#fff7e6;border:1px solid #f0d5ae;color:#8a5a12;
    border-radius:12px;padding:9px 12px;font-size:.8rem;margin-bottom:10px
  }
  .restorebar.show{display:flex}
  .deltacard{border:1px solid var(--border);border-radius:10px;background:#f4faf6;padding:7px 9px;font-size:.76rem;margin-top:6px;color:#1f5136}
  .deltacard b{color:#14432b}
  /* ================= v5 — region tabs, readout, draw bar, print dialog ================= */
  .rgtabs{display:flex;gap:6px;overflow-x:auto;padding:4px;background:#e7eef5;border-radius:12px;margin-bottom:9px;-webkit-overflow-scrolling:touch}
  .rgtabs button{flex:0 0 auto;border:none;background:transparent;padding:9px 12px;border-radius:9px;font-weight:600;
    color:var(--muted);cursor:pointer;font-size:.8rem;white-space:nowrap;min-height:38px}
  .rgtabs button[aria-selected=true]{background:#fff;color:var(--brand-dark);box-shadow:0 2px 8px rgba(16,36,52,.1)}
  .rgtabs button .dot{display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--accent);margin-left:6px;vertical-align:middle}
  .rgctl{border:1px solid var(--border);border-radius:12px;background:var(--surface-2);padding:10px}
  .rgctl .rghead{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:center;margin-bottom:6px}
  .rgctl .rgname{font-weight:700;font-size:.88rem;color:var(--primary-2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .rgctl .rrow{display:grid;grid-template-columns:70px minmax(0,1fr) 64px;gap:7px;align-items:center;font-size:.78rem;margin-top:6px}
  .rgctl .rrow input[type=range]{width:100%}
  .rgctl .rrow input[type=number]{padding:5px 6px;border-radius:8px;border:1px solid var(--border);width:100%}
  .xbtn{border:none;background:#eef4f9;color:#1f5136;border-radius:8px;padding:6px 10px;cursor:pointer;font-size:.74rem;font-weight:600}
  .xbtn.danger{background:#fdeaea;color:#b03636}
  .xbtn[aria-pressed=true]{background:#e2f7ea}
  .readout{border:1px solid var(--border);border-radius:12px;background:#fff;padding:9px;font-size:.78rem;margin-top:9px;overflow-x:auto}
  .readout table{width:100%;border-collapse:collapse;font-size:.76rem}
  .readout th,.readout td{border:1px solid var(--border);padding:4px 6px;text-align:left;white-space:nowrap}
  .readout th{background:#f2f7fb}
  .readout .up{color:#b5451c;font-weight:700}.readout .dn{color:#1a6fb0;font-weight:700}
  .deltastrip{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
  .deltastrip span{font-size:.72rem;padding:4px 9px;border-radius:999px;background:#eaf7f0;border:1px solid #bfe6ce;color:#1f5136;font-weight:600}
  .drawbar{position:absolute;left:50%;transform:translateX(-50%);bottom:20px;z-index:16;display:none;gap:8px;
    background:rgba(12,26,38,.86);border:1px solid rgba(255,255,255,.2);border-radius:999px;padding:7px 10px;backdrop-filter:blur(5px)}
  .drawbar.show{display:flex}
  .drawbar button{border:none;border-radius:999px;padding:9px 14px;font-size:.78rem;font-weight:700;cursor:pointer;min-height:40px}
  .drawbar .ok{background:#7dffb0;color:#08301c}
  .drawbar .sec{background:rgba(255,255,255,.14);color:#eaf3fa}
  .modal{position:fixed;inset:0;background:rgba(9,20,30,.55);z-index:200;display:none;align-items:center;justify-content:center;padding:16px}
  .modal.show{display:flex}
  .normbar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:10px 0 0;padding:9px 10px;
    border:1px solid var(--border);border-radius:11px;background:#f4f8fc}
  .normbar label{display:flex;align-items:center;gap:6px;font-size:.78rem;font-weight:600;color:var(--muted)}
  .normbar select{width:auto;padding:5px 8px;font-size:.78rem}
  .normbar .btn{padding:6px 10px;font-size:.76rem}
  .normnote{flex:1 1 100%;font-size:.72rem;line-height:1.45;color:var(--muted)}
  .normadj{display:inline-block;margin-left:5px;padding:0 5px;border-radius:999px;font-size:.62rem;
    font-weight:700;letter-spacing:.03em;text-transform:uppercase;background:#e6eefc;color:#1b4f8a;vertical-align:1px}
  .modal .box{background:#fff;border-radius:16px;max-width:460px;width:100%;max-height:86vh;overflow-y:auto;padding:16px;box-shadow:0 24px 60px rgba(0,0,0,.3)}
  .modal h3{margin:0 0 10px}
  @media (max-width:900px){
    .layerbar{left:10px;top:48px;max-width:calc(100% - 20px)}
    .layerbar button{padding:6px 9px;font-size:.7rem}
    .zoomdock{right:10px;bottom:78px}
  }

</style>

<style>
:root{--font-ui:'Instrument Sans','IBM Plex Sans',sans-serif;--font-body:'IBM Plex Sans',sans-serif;--bg:#f4f1ea;--panel:#fbfaf7;--line:#d8d2c7;--text:#1f2428;--muted:#66717b;--accent:#0e6b6f;--accent2:#164b57}
html,body{background:var(--bg)!important;color:var(--text)!important}
body{font-family:var(--font-body)!important}
button,.btn,.chip,select,input,textarea{border-radius:12px!important}
.tabs button[aria-selected="true"], .btn.success, .btn.primary, .viewtoggle button[aria-pressed="true"], .layerctl button[aria-pressed="true"]{background:var(--accent)!important;border-color:var(--accent)!important;color:#fff!important}
.section,.card,.acc,.sheet,.panel,.popover,.wrap,.figure,.tblwrap{background:var(--panel)!important;border-color:var(--line)!important;box-shadow:0 10px 30px rgba(20,28,36,.06)!important;border-radius:16px!important}
input,select,textarea{background:#fff!important;border:1px solid var(--line)!important;color:var(--text)!important}
button,.btn,h1,h2,h3,h4,.brand,.title{font-family:var(--font-ui)!important}
</style>

<style>
.report-action-bar{display:flex;flex-wrap:wrap;gap:10px;margin:10px 0 14px;padding:10px;background:#f7f4ee;border:1px solid #d8d2c7;border-radius:14px;position:sticky;top:8px;z-index:4}
.report-action-bar .btn{min-height:40px;display:inline-flex;align-items:center;justify-content:center}
</style>
</head>
<body>
<header>
  <svg class="brandmark" viewBox="0 0 300 90" aria-label="inKD"><g fill="#ffffff"><circle cx="30" cy="45" r="26"/><rect x="30" y="39" width="72" height="12"/><rect x="96" y="30" width="13" height="45"/><rect x="96" y="12" width="13" height="12"/><path d="M120 30h13v8c4-6 10-9 17-9 12 0 20 8 20 21v25h-13V52c0-8-4-12-11-12s-13 5-13 14v21h-13z"/><path d="M186 12h14v27l26-27h17l-29 30 31 33h-18l-27-30v30h-14z"/><path d="M246 12h24c22 0 36 12 36 32s-14 31-36 31h-24zm14 12v39h10c14 0 22-7 22-20s-8-19-22-19z"/></g></svg>
  <h1>Ceph Master Suite &amp; VTO<span class="byline">by Dr. Kartik Dholakia · standalone · offline · single file</span></h1>
  <div class="standalone-badge">Offline mode</div>
</header>

<div class="container">
  <!-- ============ VIEWER ============ -->
  <div class="left-panel">
    <div class="viewer-wrap">
      <div class="viewer-meta">
        <div id="progressWrap" style="flex:1;min-width:180px">
          <div style="display:flex;justify-content:space-between;font-size:.78rem;margin-bottom:4px">
            <span id="progressText">0 / 0 landmarks placed</span>
            <span id="calibChip" class="chip warn">Not calibrated</span>
          </div>
          <div class="progressbar"><i id="progressBar" style="width:0%"></i></div>
        </div>
        <div id="viewMeta" style="font-size:.72rem">100%</div>
      </div>
      <svg id="cephSvg" viewBox="0 0 800 600" preserveAspectRatio="xMidYMid meet">
        <defs>
          <clipPath id="loupeClip"><circle id="loupeCircle" cx="0" cy="0" r="60"/></clipPath>
          <g id="vtoDefs"></g>
        </defs>
        <g id="imageLayer"><image id="cephImage" x="0" y="0" width="800" height="600" href=""></image></g>
        <g id="vtoLayer"></g>
        <g id="traceLayer"></g>
        <g id="markerLayer"></g>
        <g id="loupeLayer" style="display:none">
          <g clip-path="url(#loupeClip)"><image id="loupeImage" x="0" y="0" width="800" height="600" href=""></image></g>
          <circle id="loupeRing" cx="0" cy="0" r="60" fill="none" stroke="#ffe066" stroke-width="2"/>
          <line id="loupeCrossH" stroke="#ffe066" stroke-width="1"/>
          <line id="loupeCrossV" stroke="#ffe066" stroke-width="1"/>
        </g>
      </svg>
      <div id="lmTooltip" role="tooltip"></div>
      <div class="layerbar" id="layerBar">
        <span class="stateswitch" id="stateSwitch">
          <button data-state="before" type="button" aria-pressed="false">Before</button>
          <button data-state="after" type="button" aria-pressed="false">After</button>
          <button data-state="overlay" type="button" aria-pressed="true">Overlay</button>
        </span>
        <button data-layer="points" aria-pressed="true">Points</button>
        <button data-layer="labels" aria-pressed="true">Labels</button>
        <button data-layer="tracing" aria-pressed="true">Tracing</button>
        <button data-layer="regions" aria-pressed="true">Regions</button>
        <button data-layer="vto" aria-pressed="true">VTO</button>
        <span class="lbslide"><span>Overlay</span><input type="range" id="globalOpacity" min="15" max="100" value="100"></span>
      </div>
      <div class="drawbar" id="drawBar">
        <button class="ok" id="drawClose" type="button">✓ Close region</button>
        <button class="sec" id="drawUndoPt" type="button">Undo point</button>
        <button class="sec" id="drawCancel" type="button">Cancel</button>
        <span class="sec" id="drawCount" style="display:inline-flex;align-items:center;padding:0 10px;border-radius:999px;font-size:.74rem;font-weight:600">0 points</span>
      </div>
      <div class="keyspop" id="keysPop">
        <div><b>Click / tap</b> place the selected landmark</div>
        <div><b>Shift + drag</b> or <b>Space + drag</b> pan the film</div>
        <div><b>Ctrl / Cmd + drag</b> move a landmark or vertex</div>
        <div><b>Wheel / pinch</b> zoom at the cursor · <b>Two fingers</b> pan</div>
        <div><b>Long-press</b> (touch) arm a point, then drag</div>
        <div><b>H</b> hold to peek at the bare radiograph</div>
        <div><b>Enter</b> or click the start dot closes the region</div>
        <div><b>Backspace</b> while drawing removes the last point</div>
        <div><b>Alt-click</b> an edge adds a vertex · <b>double-click</b> a vertex removes it</div>
        <div><b>Esc</b> cancel drawing / leave shape editing</div>
        <div><b>Del</b> remove the selected region or silhouette node</div>
        <div><b>[ / ]</b> previous / next landmark · <b>0</b> fit view · <b>+ / −</b> zoom</div>
        <div><b>1 / 2 / 3</b> Before · After · Overlay</div>
        <div><b>Ctrl+Z / Ctrl+Shift+Z</b> undo / redo</div>
      </div>
      <div class="zoomdock">
        <button id="zdIn" aria-label="Zoom in">+</button>
        <button id="zdOut" aria-label="Zoom out">&minus;</button>
        <button id="zdReset" aria-label="Reset view" style="font-size:.7rem">Fit</button>
        <button id="zdPan" aria-label="Pan mode" style="font-size:.72rem" aria-pressed="false">✋</button>
        <button id="zdUndo" aria-label="Undo" style="font-size:.8rem">↶</button>
        <button id="zdRedo" aria-label="Redo" style="font-size:.8rem">↷</button>
      </div>
      <div class="nudgepad" id="nudgePad" aria-label="Nudge the selected landmark">
        <button type="button" data-n="0,-1" aria-label="Nudge up">▲</button>
        <button type="button" data-n="-1,0" aria-label="Nudge left">◀</button>
        <button type="button" id="nudgeCoarse" aria-pressed="false" aria-label="Coarse steps">×10</button>
        <button type="button" data-n="1,0" aria-label="Nudge right">▶</button>
        <button type="button" data-n="0,1" aria-label="Nudge down">▼</button>
      </div>
      <div class="deltastrip" id="deltaStrip"></div>
      <div class="legendbar" id="legendBar">
        <span><i style="border-top-color:#ffb020"></i>Original (pre-treatment)</span>
        <span><i style="border-top-color:#2fe3c6"></i>Moved (post-VTO)</span>
        <span><i style="border-top-color:#ffb020;border-top-style:dashed"></i>Ghost of original</span>
        <span><i style="border-top-color:#2fe3c6"></i>Predicted profile</span>
      </div>
      <div class="hintbar">
        <span class="modechip" id="modeChip">Placement mode — click to place the selected landmark</span>
        <span><span class="kbd">Click</span> place · <span class="kbd">Shift-drag</span> pan · <span class="kbd">Ctrl-drag</span> move ·
        <span class="kbd">Wheel / pinch</span> zoom · <span class="kbd">H</span> peek</span>
        <button class="keysbtn" id="keysBtn" type="button">⌨ All shortcuts</button>
      </div>
      <div class="viewer-meta" style="margin:8px 0 0">
        <div style="font-size:.75rem" id="viewerHint"></div>
      </div>
    </div>
  </div>

  <!-- ============ SIDEBAR ============ -->
  <div class="right-panel">
    <div class="sheet-handle" id="sheetHandle"><i></i><span>Workflow</span></div>
    <div class="tabs" role="tablist">
      <button role="tab" id="tab-lm" aria-selected="true" data-panel="panel-lm">Landmarks</button>
      <button role="tab" id="tab-tr" aria-selected="false" data-panel="panel-tr">Tracing</button>
      <button role="tab" id="tab-vto" aria-selected="false" data-panel="panel-vto">VTO</button>
      <button role="tab" id="tab-rp" aria-selected="false" data-panel="panel-rp">Ceph report</button>
    </div>

    <!-- LANDMARKS -->
    <div class="tabpanel" id="panel-lm" role="tabpanel">
      <div class="restorebar" id="restoreBar">
        <span id="restoreTxt">An unsaved case from your last session was found.</span>
        <button class="btn secondary" id="restoreYes" style="padding:6px 10px">Restore it</button>
        <button class="btn ghost" id="restoreNo" style="padding:6px 10px">Discard</button>
      </div>
      <div class="patient-info">
        <h3>Patient Information</h3>
        <div class="patient-grid">
          <input type="text" id="patientName" placeholder="Patient name">
          <input type="number" id="patientAge" placeholder="Age (years)">
          <select id="patientSex"><option value="">Sex (optional)</option><option>Male</option><option>Female</option></select>
          <input type="text" id="patientId" placeholder="Record / ID">
        </div>
      </div>

      <div class="controls stack">
        <label for="fileInput"><strong>Upload cephalogram</strong></label>
        <input type="file" id="fileInput" accept="image/*">
        <div class="mini-note">Use a digital lateral cephalogram with a visible calibration ruler. Placement, calculation and export all run locally — nothing leaves this device.</div>
      </div>

      <div class="section">
        <h3>Calibration
          <span class="help-icon">?<span class="help-tooltip">Place Cal1 and Cal2 on two points of a known distance (ruler graticule or a known implant/ball marker), type that distance in millimetres and apply. Millimetre-based parameters stay locked until calibration is applied, so no pixel value is ever reported as a millimetre.</span></span>
        </h3>
        <div class="stack">
          <input type="number" id="calibDistance" placeholder="Known distance (mm)" step="0.1">
          <button id="applyCalib" class="btn">Apply calibration</button>
          <p id="calibInfo">Waiting for calibration.</p>
        </div>
      </div>

      <div class="section">
        <h3>Landmark selection
          <span class="help-icon">?<span class="help-tooltip">Pick a landmark, then click on the radiograph. The app auto-advances to the next unplaced landmark. Points render as a halo with the standard orthodontic abbreviation; hover or tap a point to read its full anatomical definition. Optional landmarks are only needed for the extra analyses that use them.</span></span>
        </h3>
        <div class="stack">
          <button id="placeTool" class="btn secondary">Start placing landmarks</button>
          <select id="landmarkSelect"></select>
          <div class="button-row-3">
            <button id="prevLm" class="btn secondary">◀ Prev</button>
            <button id="nextLm" class="btn secondary">Next ▶</button>
            <button id="delLm" class="btn secondary">Delete</button>
          </div>
          <div class="toggle-grid" style="margin-top:2px">
            <label class="toggle"><span>Labels</span>
              <select id="labelMode" style="width:auto;padding:5px 8px">
                <option value="abbr" selected>Short</option><option value="full">Full</option><option value="none">Hidden</option>
              </select>
            </label>
            <label class="toggle"><span>Opacity</span><input type="range" id="markerOpacity" min="20" max="100" value="100" style="width:110px"></label>
            <label class="toggle"><input type="checkbox" id="loupeToggle"><span>Magnifier loupe</span></label>
            <label class="toggle"><input type="checkbox" id="autoAdvance" checked><span>Auto-advance</span></label>
            <label class="toggle"><span>Tracing</span>
              <select id="tracingMode" style="width:auto;padding:5px 8px">
                <option value="auto" selected>Auto (after plotting)</option><option value="always">Always</option><option value="off">Off</option>
              </select>
            </label>
          </div>
          <button id="donePlot" class="btn success">Done plotting</button>
          <div class="landmark-status" id="landmarkStatus"></div>
          <div class="button-row"><button id="clearAll" class="btn secondary">Clear all points</button><button id="saveSession" class="btn secondary">Save case (.inkd.json)</button></div>
          <label class="btn ghost" style="text-align:center;cursor:pointer">Open saved case<input type="file" id="loadSession" accept=".json,.inkd,application/json" hidden></label>
        </div>
      </div>
    </div>

    <!-- TRACING -->
    <div class="tabpanel" id="panel-tr" role="tabpanel" hidden>
      <div class="section">
        <h3>Tracing layers
          <span class="help-icon">?<span class="help-tooltip">Every plane and reference line the analysis uses can be drawn. Lines appear as soon as their landmarks exist. Angle arcs are annotated with the measured value.</span></span>
        </h3>
        <div class="toggle-grid" id="traceToggles"></div>
        <div class="button-row" style="margin-top:10px">
          <button id="traceAll" class="btn secondary">Show all</button>
          <button id="traceNone" class="btn secondary">Hide all</button>
        </div>
        <div class="toggle-grid" style="margin-top:10px">
          <label class="toggle"><input type="checkbox" id="showArcs" checked><span>Angle arcs + values</span></label>
          <label class="toggle"><input type="checkbox" id="tracingOnly"><span>Tracing only (hide film)</span></label>
        </div>
      </div>
      <div class="section">
        <h3>Line legend</h3>
        <div class="toggle-grid" id="traceLegend"></div>
      </div>
    </div>

    <!-- VTO -->
    <div class="tabpanel" id="panel-vto" role="tabpanel" hidden>
      <div class="section" data-stage="silhouette">
        <h3>1 · Profile silhouette
          <span class="help-icon">?<span class="help-tooltip">Trace the soft-tissue profile yourself: click along the profile from forehead to throat, then Finish. Drag a node to move the curve, drag its blue handle to reshape both sides; Alt-drag breaks handle symmetry at sharp anatomy. Double-click the curve to add a node, double-click a node to remove it. The curve passes exactly through every node you plot.</span></span>
        </h3>
        <div class="stack">
          <div class="button-row-3">
            <button id="softDraw" class="btn success">Trace profile</button>
            <button id="softEdit" class="btn secondary">Edit nodes</button>
            <button id="softFinish" class="btn secondary">Finish</button>
          </div>
          <div class="button-row">
            <button id="softClear" class="btn secondary">Clear silhouette</button>
            <label class="toggle"><input type="checkbox" id="softGhostLine"><span>Show plotted dots</span></label>
          </div>
          <label class="toggle" style="justify-content:space-between"><span>Curve fit
            <span class="help-icon">?<span class="help-tooltip">Handle length as a fraction of the chord between nodes. The curve always passes through the plotted nodes; this only controls how tightly it hugs the straight line between them.</span></span></span>
            <input type="range" id="softSmooth" min="0" max="100" value="55" style="width:130px"></label>
          <label class="toggle" style="justify-content:space-between"><span>Transition band (mm)
            <span class="help-icon">?<span class="help-tooltip">Width of the changeover between two anatomical zones (nose → upper lip → lower lip → chin). Inside a zone the response follows that zone's landmarks; across a boundary it switches over this band, so a chin movement cannot drag the nose. 4–8 mm suits most profiles.</span></span></span>
            <input type="range" id="softBand" min="2" max="20" step="1" value="6" style="width:130px"></label>
          <div class="mini-note" id="softInfo"></div>
        </div>
      </div>

      <div class="section" data-stage="regions">
        <h3>2 · Movable regions
          <span class="help-icon">?<span class="help-tooltip">A region is a cut piece of the radiograph with its own translation and rotation. Choose the anatomical role first — the role decides which soft-tissue response the region drives — then draw the outline: click each corner, then Close polygon (Enter, double-click, or click the first point again). A→P positive = forward (advancement), vertical positive = downward, rotation positive = clockwise. Millimetre movements need calibration.</span></span>
        </h3>
        <div class="stack">
          <label class="toggle" style="justify-content:space-between"><span>Role of next region</span>
            <select id="regionRole" style="width:auto"></select></label>
          <div class="button-row">
            <button id="regionDraw" class="btn success">Draw region</button>
            <button id="vtoReset" class="btn secondary">Reset movements</button>
          </div>
          <label class="toggle" style="justify-content:space-between"><span>Outline smoothing</span>
            <input type="range" id="smoothDefault" min="0" max="100" value="65" style="width:130px"></label>
          <div class="mini-note" id="regionInfo">Regions are always drawn by you — v8 no longer generates preset polygons, which never matched real cut lines.</div>
        </div>
        <div id="regionList" style="margin-top:8px"></div>
      </div>


      <div class="section" data-stage="autorot">
        <h3>3 · Mandibular autorotation
          <span class="help-icon">?<span class="help-tooltip">Maxillary impaction lets the mandible rotate closed about the condyle. The angle is computed geometrically as the arc subtended at the condyle by the vertical change at the posterior occlusal contact, not applied as a flat ratio.</span></span>
        </h3>
        <div class="stack">
          <button id="autoRot" class="btn secondary">Compute autorotation from maxillary impaction</button>
          <div class="mini-note" id="autoRotInfo">Needs a maxilla region with vertical movement, plus Co (or Ar) and the posterior occlusal point.</div>
        </div>
      </div>

      <div class="section" data-stage="ratios">
        <h3>4 · Soft-tissue response ratios
          <span class="help-icon">?<span class="help-tooltip">Soft-to-hard movement ratios from the orthognathic and orthodontic prediction literature. Editable so you can substitute your own population data. H = horizontal (anteroposterior), V = vertical.</span></span>
        </h3>
        <div style="overflow-x:auto"><table class="ratio-table" id="ratioTable"></table></div>
        <button id="ratioReset" class="btn secondary" style="margin-top:8px">Restore default ratios</button>
      </div>

      <div class="section" data-stage="simulation">
        <h3>5 · Simulation</h3>
        <div class="toggle-grid">
          <label class="toggle"><input type="checkbox" id="vtoShow" checked><span>Show simulation</span></label>
          <label class="toggle"><input type="checkbox" id="vtoGhost" checked><span>Ghost of original</span></label>
          <label class="toggle"><span>Overlay</span><input type="range" id="vtoOpacity" min="20" max="100" value="85" style="width:100px"></label>
          <label class="toggle"><input type="checkbox" id="vtoMarkers"><span>Predicted points</span></label>
        </div>
        <div class="button-row" style="margin-top:9px">
          <button id="vtoCompute" class="btn success">Compute VTO</button>
        </div>
        <div id="vtoReadout" class="readout"></div>
        <div id="vtoWarn" class="warnbox"></div>
        <div id="vtoOut" class="report" style="margin-top:10px"></div>
      </div>

      <div class="section" data-stage="comments">
        <h3>6 · Comments and case notes</h3>
        <textarea id="vtoComments" placeholder="Treatment objectives, mechanics, anchorage plan, surgical prescription, consent notes…"></textarea>
        <textarea id="caseNotes" style="margin-top:8px" placeholder="Chief complaint, history, clinical findings, diagnosis, treatment plan…"></textarea>
      </div>
    </div>


    <!-- REPORT -->
    <div class="tabpanel" id="panel-rp" role="tabpanel" hidden>
      <div class="section">
        <h3>Composite analysis
          <span class="help-icon">?<span class="help-tooltip">Computes Steiner, Downs, Tweed, Jarabak/Björk, McNamara, Ricketts and Burstone soft-tissue parameters. Angles use anatomically fixed conventions (not raw screen coordinates) and signed distances respect the facing direction of the film, so left- and right-facing radiographs give identical results.</span></span>
        </h3>
        <div class="button-row">
          <button id="computeBtn" class="btn success">Compute all parameters</button>
          <button id="printBtn" class="btn warning">Export PDF (print)</button>
        </div>
        <div class="button-row" style="margin-top:8px">
          <button id="exportHTML" class="btn">Export master HTML report</button>
          <button id="copyBtn" class="btn secondary">Copy summary</button>
        </div>
        <div id="reportActionBar" class="report-action-bar">
  <button id="computeBtnMirror" class="btn success">Compute all parameters</button>
  <button id="computeVTOMirror" class="btn secondary">Compute VTO</button>
  <button id="exportHTMLMirror" class="btn">Export HTML report</button>
  <button id="copyBtnMirror" class="btn secondary">Copy summary</button>
</div>
<div id="reportSection" class="report" style="margin-top:10px"></div>
      </div>
      <div class="disclaimer">
        <p><strong>Disclaimer:</strong> This report is for educational and clinical-support purposes only. Norms and inferences vary with age, sex, growth stage, ethnicity, radiographic technique, magnification and analysis philosophy. Landmark identification error of ±0.5–2 mm is expected; values are displayed to 0.1° / 0.1 mm for arithmetic transparency, not to imply that precision. Clinical correlation is essential before diagnosis or treatment planning.</p>
      </div>
    </div>
  </div>
</div>

<div id="printRoot"></div>
<div class="modal" id="printModal">
  <div class="box">
    <h3>Export PDF — choose what to print</h3>
    <div class="mini-note" style="margin-bottom:8px">The figure prints exactly as configured here.</div>
    <div class="stack">
      <select id="pmFigure">
        <option value="overlay">Figure: tracing over radiograph</option>
        <option value="film">Figure: radiograph only</option>
        <option value="trace">Figure: tracing only (no film)</option>
        <option value="vto">Figure: VTO overlay</option>
        <option value="both">Figure: radiograph + tracing-only, side by side</option>
      </select>
      <div class="toggle-grid" style="margin-top:4px">
        <label class="toggle"><input type="checkbox" id="pmCephReport" checked><span>Analysis tables</span></label>
        <label class="toggle"><input type="checkbox" id="pmVTO" checked><span>VTO + movements</span></label>
        <label class="toggle"><input type="checkbox" id="pmNotes" checked><span>Case notes</span></label>
        <label class="toggle"><input type="checkbox" id="pmCoords"><span>Landmark coordinates</span></label>
      </div>
      <div class="button-row" style="margin-top:8px">
        <button class="btn success" id="pmGo">Print / save PDF</button>
        <button class="btn secondary" id="pmCancel">Cancel</button>
      </div>
    </div>
  </div>
</div>

<script>
document.addEventListener('DOMContentLoaded', function(){
(function(){
'use strict';

/* ==========================================================================
   LANDMARK DICTIONARY
   ========================================================================== */
const LM = [
  {k:'Cal1', a:'Cal1', n:'Calibration point 1', g:'calib', d:'First end of a known reference distance (ruler graticule, ball marker).'},
  {k:'Cal2', a:'Cal2', n:'Calibration point 2', g:'calib', d:'Second end of the same known reference distance.'},

  {k:'S',    a:'S',    n:'Sella', g:'skeletal', d:'Geometric centre of the pituitary fossa (sella turcica).'},
  {k:'N',    a:'N',    n:'Nasion', g:'skeletal', d:'Most anterior point of the frontonasal suture in the midsagittal plane.'},
  {k:'A',    a:'A',    n:'Point A (subspinale)', g:'skeletal', d:'Deepest midline concavity of the maxillary alveolar process between ANS and prosthion.'},
  {k:'B',    a:'B',    n:'Point B (supramentale)', g:'skeletal', d:'Deepest midline concavity of the mandibular symphysis between infradentale and pogonion.'},
  {k:'Pog',  a:'Pog',  n:'Pogonion', g:'skeletal', d:'Most anterior point of the bony chin in the midsagittal plane.'},
  {k:'Gn',   a:'Gn',   n:'Gnathion', g:'skeletal', d:'Most anteroinferior point on the symphysis, midway between pogonion and menton.'},
  {k:'Me',   a:'Me',   n:'Menton', g:'skeletal', d:'Most inferior point of the mandibular symphysis.'},
  {k:'Go',   a:'Go',   n:'Gonion', g:'skeletal', d:'Most posteroinferior point at the angle of the mandible (bisector of ramus and body tangents).'},
  {k:'Po',   a:'Po',   n:'Porion', g:'skeletal', d:'Most superior point of the external auditory meatus (anatomic porion).'},
  {k:'Or',   a:'Or',   n:'Orbitale', g:'skeletal', d:'Most inferior point on the inferior margin of the bony orbit.'},
  {k:'Ar',   a:'Ar',   n:'Articulare', g:'skeletal', d:'Intersection of the posterior border of the mandibular ramus with the inferior surface of the basilar bone.'},
  {k:'ANS',  a:'ANS',  n:'Anterior nasal spine', g:'skeletal', d:'Tip of the anterior nasal spine, anterior limit of the palatal plane.'},
  {k:'PNS',  a:'PNS',  n:'Posterior nasal spine', g:'skeletal', d:'Most posterior point of the hard palate, posterior limit of the palatal plane.'},
  {k:'Ba',   a:'Ba',   n:'Basion', g:'skeletal', opt:true, d:'Most inferior-posterior point on the anterior margin of the foramen magnum.'},
  {k:'Co',   a:'Co',   n:'Condylion', g:'skeletal', opt:true, d:'Most superior-posterior point on the mandibular condyle.'},

  {k:'U1i',  a:'U1i',  n:'Upper incisor incisal edge', g:'dental', d:'Incisal tip of the most prominent maxillary central incisor.'},
  {k:'U1a',  a:'U1a',  n:'Upper incisor apex', g:'dental', d:'Root apex of the same maxillary central incisor.'},
  {k:'L1i',  a:'L1i',  n:'Lower incisor incisal edge', g:'dental', d:'Incisal tip of the most prominent mandibular central incisor.'},
  {k:'L1a',  a:'L1a',  n:'Lower incisor apex', g:'dental', d:'Root apex of the same mandibular central incisor.'},
  {k:'OcA',  a:'OcA',  n:'Occlusal plane — anterior', g:'dental', d:'Midpoint of the incisal overlap (functional occlusal plane anterior reference).'},
  {k:'OcP',  a:'OcP',  n:'Occlusal plane — posterior', g:'dental', d:'Midpoint of the distal-most molar cuspal overlap.'},

  {k:'G',    a:'G',    n:"Glabella (soft tissue)", g:'soft', d:'Most prominent soft-tissue point of the forehead in the midsagittal plane.'},
  {k:'Pn',   a:'Pn',   n:'Pronasale', g:'soft', d:'Most prominent point of the nasal tip.'},
  {k:'Cm',   a:'Cm',   n:'Columella', g:'soft', d:'Most anterior-inferior point of the columella of the nose.'},
  {k:'Sn',   a:'Sn',   n:'Subnasale', g:'soft', d:'Point where the columella meets the upper lip in the midsagittal plane.'},
  {k:"A'",   a:"A'",   n:'Labial superior sulcus (soft A)', g:'soft', opt:true, d:'Deepest point of the upper lip concavity between subnasale and labrale superius. Optional — anchors the upper lip base so incisor movement rolls smoothly out of the nasal base.'},
  {k:'UL',   a:'UL',   n:'Labrale superius (upper lip)', g:'soft', d:'Most anterior point of the upper lip vermilion.'},
  {k:'Sto',  a:'Sto',  n:'Stomion', g:'soft', opt:true, d:'Point where the upper and lower lips meet at rest. Optional — separates the upper- and lower-lip response.'},
  {k:'LL',   a:'LL',   n:'Labrale inferius (lower lip)', g:'soft', d:'Most anterior point of the lower lip vermilion.'},
  {k:'Si',   a:'Si',   n:'Mentolabial sulcus (submentale)', g:'soft', d:'Deepest point of the soft-tissue concavity between lower lip and chin.'},
  {k:"Pog'", a:"Pog'", n:'Soft-tissue pogonion', g:'soft', d:'Most anterior point of the soft-tissue chin.'},
  {k:"Gn'",  a:"Gn'",  n:'Soft-tissue gnathion', g:'soft', opt:true, d:'Most anterior-inferior point of the soft-tissue chin. Optional — carries the chin change around the contour.'},
  {k:"Me'",  a:"Me'",  n:'Soft-tissue menton', g:'soft', opt:true, d:'Most inferior point of the soft-tissue chin. Optional — needed for a smooth vertical chin response.'},
  {k:'Aalv', a:'Aalv', n:'Labial alveolus below A', g:'skeletal', opt:true, d:'Labial surface of the maxillary alveolus about 3 mm below point A. With A-prime this gives Holdaway basic upper lip thickness.'},
  {k:'U1L',  a:'U1L',  n:'Labial surface of U1 crown', g:'dental', opt:true, d:'Most labial point of the maxillary central incisor crown. With UL this gives Holdaway upper lip thickness at the vermillion.'},
  {k:"N'",   a:"N'",   n:'Soft-tissue nasion', g:'soft', opt:true, d:'Deepest point of the soft-tissue nasal root. Carries the Schwarz nasion perpendicular (Pn).'},
  {k:"B'",   a:"B'",   n:'Soft-tissue B point', g:'soft', opt:true, d:'Deepest midline concavity between the lower lip and the chin. Arnett B-prime.'},
  {k:"OR'",  a:"OR'",  n:'Soft-tissue orbital rim', g:'soft', opt:true, d:'Soft tissue over the osseous orbital rim below the pupil. Arnett marks this with a metallic bead.'},
  {k:"CB'",  a:"CB'",  n:'Cheekbone contour', g:'soft', opt:true, d:'Malar height of contour. Arnett marks this with a metallic bead.'},
  {k:"SP'",  a:"SP'",  n:'Subpupil', g:'soft', opt:true, d:'Midway between the orbital rim and alar base, below the pupil. Arnett metallic bead.'},
  {k:"AB'",  a:"AB'",  n:'Alar base', g:'soft', opt:true, d:'Deepest depression at the alar base of the nose. Arnett metallic bead.'},
  {k:'C',    a:'C',    n:'Cervical point (throat)', g:'soft', opt:true, d:'Innermost point of the submental-cervical curve. Optional — terminates the chin response so the throat is not dragged with the chin.'}
];
const LMBY = {}; LM.forEach(l=>LMBY[l.k]=l);
const GROUPNAMES = {calib:'Calibration', skeletal:'Skeletal', dental:'Dental', soft:'Soft tissue'};
const GROUPCOLORS = {calib:'#9be15d', skeletal:'#f2c14e', dental:'#4fc3f7', soft:'#ff8fb1'};

/* ==========================================================================
   DOM
   ========================================================================== */
const $ = id => document.getElementById(id);
const svg=$('cephSvg'), cephImage=$('cephImage'), loupeImage=$('loupeImage'),
      markerLayer=$('markerLayer'), traceLayer=$('traceLayer'), loupeLayer=$('loupeLayer'),
      tooltip=$('lmTooltip'), statusDiv=$('landmarkStatus'), select=$('landmarkSelect'),
      calibInfo=$('calibInfo'), reportSection=$('reportSection'), viewMeta=$('viewMeta');

/* ==========================================================================
   STATE
   ========================================================================== */
let base = {w:800, h:600};
let viewBox = {x:0,y:0,width:800,height:600};
let pts = {};                 // key -> {x,y}
let order = [];               // placement history for undo
let scaleMM = null;           // mm per pixel (null = uncalibrated)
let current = 0;              // index into LM
let results = null;
let dragKey = null, dragOff={x:0,y:0};
let labelMode='abbr', markerOpacity=1, loupeOn=false;

/* ---- v4 state ---- */
const layers = {points:true, labels:true, tracing:true, regions:true, vto:true};
let peek = false;                 // hold H to inspect the bare film
let panMode = false;              // space-hold / toolbar pan
let editUID = null;               // region whose vertices are editable
let dragVertex = null;            // {uid, idx}
let dragRegion = null;            // {uid, x, y, dx0, dy0}
let history = [], future = [];
let autosaveTimer = null, vtoTimer = null;
const AUTOSAVE_KEY = 'inkd-cca-autosave-v4';
/* --------------------------------------------------------------------------
   Autosave store.
   localStorage caps at roughly 5 MB, and a base64 cephalogram alone usually
   exceeds that, so the old fallback dropped the radiograph from almost every
   real case. IndexedDB has no comparable cap, so the film survives a reload.
   localStorage is kept only as a fallback for browsers that refuse IndexedDB. */
const IDB_NAME='inkd-cca', IDB_STORE='cases';
function idbOpen(){
  return new Promise((res,rej)=>{
    if(!self.indexedDB) return rej(new Error('no indexedDB'));
    const rq = indexedDB.open(IDB_NAME,1);
    rq.onupgradeneeded = () => { const db=rq.result; if(!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE); };
    rq.onsuccess = () => res(rq.result);
    rq.onerror   = () => rej(rq.error);
  });
}
function idbRun(mode, fn){
  return idbOpen().then(db => new Promise((res,rej)=>{
    const tx = db.transaction(IDB_STORE, mode);
    const rq = fn(tx.objectStore(IDB_STORE));
    tx.oncomplete = () => res(rq ? rq.result : undefined);
    tx.onerror = tx.onabort = () => rej(tx.error);
  }));
}
function storeSave(data){
  return idbRun('readwrite', st => st.put(data, AUTOSAVE_KEY))
    .catch(()=>{ /* fall back, dropping the film only if it will not fit */
      try{ localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(data)); }
      catch(_){ try{ const d=Object.assign({},data,{image:'',imageDropped:true});
                     localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(d)); }catch(__){} }
    });
}
function storeLoad(){
  return idbRun('readonly', st => st.get(AUTOSAVE_KEY))
    .then(v => v || null)
    .catch(()=>{ try{ return JSON.parse(localStorage.getItem(AUTOSAVE_KEY)||'null'); }catch(_){ return null; } });
}
function storeClear(){
  storeClear();
  return idbRun('readwrite', st => st.delete(AUTOSAVE_KEY)).catch(()=>{});
}

/* ==========================================================================
   GEOMETRY  (orientation-aware)
   ========================================================================== */
const P = k => pts[k] || null;
const has = (...ks) => ks.every(k=>pts[k]);
const sub = (a,b)=>({x:a.x-b.x, y:a.y-b.y});
const len = v => Math.hypot(v.x,v.y);
const norm = v => { const m=len(v); return m? {x:v.x/m,y:v.y/m} : null; };
const dot = (a,b)=>a.x*b.x+a.y*b.y;
const dist = (a,b)=>Math.hypot(b.x-a.x,b.y-a.y);

/** angle between two direction vectors, 0-180 */
function angV(v1,v2){
  const a=norm(v1), b=norm(v2); if(!a||!b) return null;
  return Math.acos(Math.max(-1,Math.min(1,dot(a,b))))*180/Math.PI;
}
/** unsigned angle at vertex B of A-B-C */
function ang3(A,B,C){ if(!A||!B||!C) return null; return angV(sub(A,B), sub(C,B)); }
/** acute (<=90) angle between line AB and line CD */
function angAcute(A,B,C,D){ if(!A||!B||!C||!D) return null; const a=angV(sub(B,A),sub(D,C)); return a===null?null:(a>90?180-a:a); }

/**
 * Facing direction of the film: +1 when the face points to the right of the
 * image, -1 when it points left. Derived from several anteroposterior
 * landmark pairs so a single mis-clicked point cannot flip every signed value.
 */
function facing(){
  let v=0;
  const pairs=[['S','N'],['Po','Or'],['PNS','ANS'],['Go','Me'],['Ar','Pog']];
  pairs.forEach(([p,a])=>{ if(has(p,a)) v += Math.sign(P(a).x - P(p).x); });
  if(!v && has('S','N')) v = Math.sign(P('N').x - P('S').x);
  return v>=0 ? 1 : -1;
}
/** unit normal of line AB, flipped so that it points anteriorly */
function anteriorNormal(A,B){
  const u=norm(sub(B,A)); if(!u) return null;
  let n={x:-u.y, y:u.x};
  if(n.x*facing() < 0) n={x:-n.x,y:-n.y};
  return n;
}
/** unit normal of line AB, flipped so that it points superiorly (screen y grows downward) */
function superiorNormal(A,B){
  const u=norm(sub(B,A)); if(!u) return null;
  let n={x:-u.y, y:u.x};
  if(n.y > 0) n={x:-n.x,y:-n.y};
  return n;
}
/** direction along AB oriented anteriorly */
function anteriorDir(A,B){
  let u=norm(sub(B,A)); if(!u) return null;
  if(u.x*facing() < 0) u={x:-u.x,y:-u.y};
  return u;
}
/** signed perpendicular distance of Pt from line AB, positive = anterior, in mm */
function signedPerpMM(Pt,A,B){
  if(!Pt||!A||!B) return null; const n=anteriorNormal(A,B); if(!n||scaleMM===null) return null;
  return dot(n, sub(Pt,A))*scaleMM;
}
function projOnLine(Pt,A,B){
  if(!Pt||!A||!B) return null;
  const d=sub(B,A), den=dot(d,d); if(!den) return null;
  const t=dot(sub(Pt,A),d)/den;
  return {x:A.x+t*d.x, y:A.y+t*d.y};
}
/** intersection of line AB with line CD (for arc placement) */
function intersect(A,B,C,D){
  const a=sub(B,A), b=sub(D,C), den=a.x*b.y-a.y*b.x;
  if(Math.abs(den)<1e-9) return null;
  const t=((C.x-A.x)*b.y-(C.y-A.y)*b.x)/den;
  return {x:A.x+t*a.x, y:A.y+t*a.y};
}

/* ==========================================================================
   MEASUREMENTS
   Conventions are anatomical, never raw screen X/Y.
   ========================================================================== */
function computeAll(){
  const R = {};
  const f = facing();
  R._facing = f;
  R._calibrated = scaleMM !== null;

  /* ---------- Cranial base / skeletal sagittal ---------- */
  R.SNA = ang3(P('S'),P('N'),P('A'));
  R.SNB = ang3(P('S'),P('N'),P('B'));
  R.ANB = (R.SNA===null||R.SNB===null) ? null : signedANB();
  R.SNPog = ang3(P('S'),P('N'),P('Pog'));

  /* Wits: project A and B on the occlusal plane, along an anteriorly oriented axis.
     Positive = AO ahead of BO = Class II skeletal tendency. */
  if(has('A','B','OcA','OcP') && scaleMM!==null){
    const u = anteriorDir(P('OcA'),P('OcP'));
    const AO = projOnLine(P('A'),P('OcA'),P('OcP'));
    const BO = projOnLine(P('B'),P('OcA'),P('OcP'));
    R.Wits = dot(u, sub(AO,BO))*scaleMM;
  } else R.Wits=null;

  /* McNamara: signed distance of A (and Pog) from the perpendicular to FH through N */
  if(has('N','Po','Or','A')){
    const fh = norm(sub(P('Or'),P('Po')));
    const perpEnd = {x:P('N').x - fh.y, y:P('N').y + fh.x};
    R.AtoNperp = signedPerpMM(P('A'), P('N'), perpEnd);
    R.PogToNperp = has('Pog') ? signedPerpMM(P('Pog'), P('N'), perpEnd) : null;
  } else { R.AtoNperp=null; R.PogToNperp=null; }

  /* Downs facial angle: posterior-inferior angle between FH and facial plane N-Pog */
  R.FacialAngle = has('Po','Or','N','Pog') ? angV(sub(P('Po'),P('Or')), sub(P('Pog'),P('N'))) : null;

  /* Angle of convexity N-A-Pog: signed, positive when A is anterior to N-Pog */
  if(has('N','A','Pog')){
    const raw = 180 - ang3(P('N'),P('A'),P('Pog'));
    const side = anteriorNormal(P('N'),P('Pog'));
    const s = dot(side, sub(P('A'),P('N'))) >= 0 ? 1 : -1;
    R.Convexity = raw * s;
  } else R.Convexity=null;

  /* A-B plane angle: negative when B is posterior to the facial plane (usual) */
  if(has('N','Pog','A','B')){
    const mag = angAcute(P('N'),P('Pog'),P('A'),P('B'));
    const nrm = anteriorNormal(P('N'),P('Pog'));
    const s = dot(nrm, sub(P('B'),P('N'))) >= 0 ? 1 : -1;
    R.ABPlane = mag * s;
  } else R.ABPlane=null;

  R.NSBa = has('N','S','Ba') ? ang3(P('N'),P('S'),P('Ba')) : null;

  /* ---------- Vertical / growth ---------- */
  /* Steiner uses Go-Gn; Tweed FMA uses Go-Me. Both reported separately. */
  R.SNGoGn = has('S','N','Go','Gn') ? angAcute(P('S'),P('N'),P('Go'),P('Gn')) : null;
  R.SNGoMe = has('S','N','Go','Me') ? angAcute(P('S'),P('N'),P('Go'),P('Me')) : null;
  R.FMA    = has('Po','Or','Go','Me') ? angAcute(P('Po'),P('Or'),P('Go'),P('Me')) : null;
  R.MLNL   = has('ANS','PNS','Go','Me') ? angAcute(P('ANS'),P('PNS'),P('Go'),P('Me')) : null;
  R.PPFH   = has('Po','Or','ANS','PNS') ? angAcute(P('Po'),P('Or'),P('ANS'),P('PNS')) : null;
  R.OPSN   = has('S','N','OcA','OcP') ? angAcute(P('S'),P('N'),P('OcA'),P('OcP')) : null;
  R.OPFH   = has('Po','Or','OcA','OcP') ? angAcute(P('Po'),P('Or'),P('OcA'),P('OcP')) : null;
  R.YAxis  = has('Po','Or','S','Gn') ? angAcute(P('Po'),P('Or'),P('S'),P('Gn')) : null;
  R.SNGn   = has('S','N','Gn') ? ang3(P('N'),P('S'),P('Gn')) : null;

  R.NSAr  = ang3(P('N'),P('S'),P('Ar'));
  R.SArGo = ang3(P('S'),P('Ar'),P('Go'));
  R.ArGoMe= ang3(P('Ar'),P('Go'),P('Me'));
  R.BjorkSum = (R.NSAr!==null&&R.SArGo!==null&&R.ArGoMe!==null) ? R.NSAr+R.SArGo+R.ArGoMe : null;
  R.NGoAr = ang3(P('N'),P('Go'),P('Ar'));
  R.NGoMe = ang3(P('N'),P('Go'),P('Me'));

  /* Facial heights — reported explicitly as upper and lower fractions of N-Me */
  if(has('N','ANS','Me')){
    const uafh = dist(P('N'),P('ANS')), lafh = dist(P('ANS'),P('Me')), tafh = dist(P('N'),P('Me'));
    R.UAFHpct = tafh ? uafh/tafh*100 : null;
    R.LAFHpct = tafh ? lafh/tafh*100 : null;
    R.UAFHmm = scaleMM!==null ? uafh*scaleMM : null;
    R.LAFHmm = scaleMM!==null ? lafh*scaleMM : null;
    R.TAFHmm = scaleMM!==null ? tafh*scaleMM : null;
  } else { R.UAFHpct=R.LAFHpct=R.UAFHmm=R.LAFHmm=R.TAFHmm=null; }
  if(has('S','Go','N','Me')){
    const pfh=dist(P('S'),P('Go')), afh=dist(P('N'),P('Me'));
    R.Jarabak = afh ? pfh/afh*100 : null;
    R.PFHmm = scaleMM!==null ? pfh*scaleMM : null;
  } else { R.Jarabak=null; R.PFHmm=null; }

  /* McNamara effective lengths (need Condylion) */
  R.CoA  = has('Co','A')  && scaleMM!==null ? dist(P('Co'),P('A'))*scaleMM  : null;
  R.CoGn = has('Co','Gn') && scaleMM!==null ? dist(P('Co'),P('Gn'))*scaleMM : null;
  R.MaxMandDiff = (R.CoA!==null&&R.CoGn!==null) ? R.CoGn-R.CoA : null;

  /* ---------- Dental ---------- */
  /* U1-SN measured posterosuperiorly: between N->S and apex->incisal edge. */
  R.U1SN = has('S','N','U1a','U1i') ? angV(sub(P('S'),P('N')), sub(P('U1i'),P('U1a'))) : null;
  /* U1 to palatal plane, measured posteriorly (norm 110). */
  R.U1PP = has('ANS','PNS','U1a','U1i') ? angV(sub(P('PNS'),P('ANS')), sub(P('U1i'),P('U1a'))) : null;
  /* IMPA: mandibular plane anteriorly (Go->Me) vs lower incisor apex->edge. */
  R.IMPA = has('Go','Me','L1a','L1i') ? angV(sub(P('Me'),P('Go')), sub(P('L1i'),P('L1a'))) : null;
  R.FMIA = (R.FMA!==null && R.IMPA!==null) ? 180 - R.FMA - R.IMPA : null;
  /* Interincisal angle: measured between the two long axes through the incisal
     region, i.e. edge->apex for both teeth. Perfectly upright, parallel incisors
     give 180°; proclination reduces the angle (norm 131 ± 9). */
  R.Interincisal = has('U1a','U1i','L1a','L1i') ? angV(sub(P('U1a'),P('U1i')), sub(P('L1a'),P('L1i'))) : null;
  /* U1 / L1 to N-A and N-B (Steiner) — acute angle between the two lines. */
  R.U1NAang = has('N','A','U1a','U1i') ? angAcute(P('N'),P('A'),P('U1a'),P('U1i')) : null;
  R.U1NAmm  = has('N','A','U1i') ? signedPerpMM(P('U1i'),P('N'),P('A')) : null;
  R.L1NBang = has('N','B','L1a','L1i') ? angAcute(P('N'),P('B'),P('L1a'),P('L1i')) : null;
  R.L1NBmm  = has('N','B','L1i') ? signedPerpMM(P('L1i'),P('N'),P('B')) : null;
  R.PogNBmm = has('N','B','Pog') ? signedPerpMM(P('Pog'),P('N'),P('B')) : null;

  /* Overjet along the occlusal plane, overbite perpendicular to it. Falls back
     to Frankfort horizontal when the occlusal plane is not yet traced. */
  (function(){
    let A=null,B=null;
    if(has('OcA','OcP')){A=P('OcA');B=P('OcP');}
    else if(has('Po','Or')){A=P('Po');B=P('Or');}
    if(!A||!B||!has('U1i','L1i')||scaleMM===null){R.Overjet=null;R.Overbite=null;return;}
    const u=anteriorDir(A,B), n=superiorNormal(A,B);
    R.Overjet  = dot(u, sub(P('U1i'),P('L1i')))*scaleMM;
    R.Overbite = dot(n, sub(P('L1i'),P('U1i')))*scaleMM;
  })();

  /* ---------- Soft tissue ---------- */
  R.Nasolabial = ang3(P('Cm'),P('Sn'),P('UL'));
  R.ULE = has('UL','Pn',"Pog'") ? signedPerpMM(P('UL'),P('Pn'),P("Pog'")) : null;
  R.LLE = has('LL','Pn',"Pog'") ? signedPerpMM(P('LL'),P('Pn'),P("Pog'")) : null;
  R.SoftConvexity = has('G','Sn',"Pog'") ? 180 - ang3(P('G'),P('Sn'),P("Pog'")) : null;
  R.TotalConvexity = has('G','Pn',"Pog'") ? 180 - ang3(P('G'),P('Pn'),P("Pog'")) : null;
  R.Labiomental = ang3(P('LL'),P('Si'),P("Pog'"));
  /* Merrifield Z-angle: FH vs profile line from Pog' through the more prominent lip */
  if(has('Po','Or',"Pog'") && (has('UL')||has('LL'))){
    const nrm = has('Pn')? null : null;
    let lip = P('UL');
    if(has('UL','LL')){
      const ref = anteriorDir(P('Po'),P('Or'));
      lip = dot(ref,sub(P('UL'),P('LL')))>=0 ? P('UL') : P('LL');
    } else lip = P('UL')||P('LL');
    R.ZAngle = angAcute(P('Po'),P('Or'),P("Pog'"),lip);
  } else R.ZAngle=null;

  /* ------------------------------------------------------------------------
     Holdaway lip thickness and strain, Schwarz profile field, Arnett TVL.
     All three are millimetre-based, so all three stay null until the film is
     calibrated rather than quietly reporting pixels.
     ------------------------------------------------------------------------ */
  /* anterior component of (Bto - Afrom) in mm, measured along Frankfort */
  function antMM(Afrom, Bto){
    if(!Afrom || !Bto || scaleMM===null) return null;
    const u = has('Po','Or') ? anteriorDir(P('Po'), P('Or')) : {x:facing(), y:0};
    if(!u) return null;
    return dot(u, sub(Bto, Afrom)) * scaleMM;
  }
  /* a vertical reference line through Pt, perpendicular to Frankfort */
  function vertThrough(Pt){
    if(!Pt || !has('Po','Or')) return null;
    const n = superiorNormal(P('Po'), P('Or'));
    if(!n) return null;
    return [Pt, {x:Pt.x + n.x*200, y:Pt.y + n.y*200}];
  }
  function distFromVert(Pt, through){
    const ln = vertThrough(through);
    if(!ln || !Pt) return null;
    return signedPerpMM(Pt, ln[0], ln[1]);
  }
  const okNum = v => (v!==null && v!==undefined && !Number.isNaN(v));

  /* --- Holdaway lip thickness and strain --- */
  if(has('Aalv',"A'")) R.ULbasic = antMM(P('Aalv'), P("A'"));
  if(has('U1L','UL'))  R.ULverm  = antMM(P('U1L'),  P('UL'));
  if(okNum(R.ULbasic) && okNum(R.ULverm)) R.ULstrain = R.ULbasic - R.ULverm;

  /* --- Schwarz profile field ---
     Pn is the Frankfort perpendicular through soft-tissue nasion, Po the one
     through orbitale, and the jaw profile field is the band between them.
     Face type is read from subnasale against Pn; chin inclination from
     pogonion-prime against its expected mid-field position, relative to how
     far subnasale itself has moved. The tolerance used for the bands is one
     third of the field width, the displacement Kunz et al. used when
     constructing Schwarz's ante- and retrofaces. */
  if(has("N'",'Po','Or','Sn')){
    const fw = distFromVert(P("N'"), P('Or'));
    R.SchwarzField = (fw===null || fw===undefined) ? null : Math.abs(fw);
    R.SchwarzSn    = distFromVert(P('Sn'), P("N'"));
    if(has("Pog'") && okNum(R.SchwarzField) && okNum(R.SchwarzSn))
      R.SchwarzPog = distFromVert(P("Pog'"), P("N'")) + R.SchwarzField/2 - R.SchwarzSn;
    if(okNum(R.SchwarzField) && R.SchwarzField < 1) R.SchwarzField = null;   /* degenerate field */
  }

  /* --- Arnett true vertical line ---
     Arnett places the TVL through subnasale perpendicular to natural head
     position. A routine film is not necessarily taken in NHP, so this builds
     the line perpendicular to Frankfort instead and the report says so. */
  if(has('Sn','Po','Or')){
    const T = key => (has(key) ? distFromVert(P(key), P('Sn')) : null);
    R.tvlG   = T('G');    R.tvlOR  = T("OR'"); R.tvlCB  = T("CB'");
    R.tvlSP  = T("SP'");  R.tvlAB  = T("AB'"); R.tvlNP  = T('Pn');
    R.tvlA   = T("A'");   R.tvlULA = T('UL');  R.tvlMx1 = T('U1i');
    R.tvlMd1 = T('L1i');  R.tvlLLA = T('LL');  R.tvlB   = T("B'");
    R.tvlPog = T("Pog'");
    const h = (a,b) => (okNum(a) && okNum(b)) ? a-b : null;
    R.harMd1Pog = h(R.tvlMd1, R.tvlPog);
    R.harLLAPog = h(R.tvlLLA, R.tvlPog);
    R.harBPog   = h(R.tvlB,   R.tvlPog);
    R.harSnPog  = okNum(R.tvlPog) ? -R.tvlPog : null;
    R.harAB     = h(R.tvlA,   R.tvlB);
    R.harULLL   = h(R.tvlULA, R.tvlLLA);
    R.harORA    = h(R.tvlA,   R.tvlOR);
    R.harORPog  = h(R.tvlPog, R.tvlOR);
    R.harGA     = h(R.tvlA,   R.tvlG);
    R.harGPog   = h(R.tvlPog, R.tvlG);
    if(has('G','Sn',"Pog'")) R.arnettFacial = ang3(P('G'), P('Sn'), P("Pog'"));
  }

  function signedANB(){
    /* ANB is SNA - SNB, but SNA/SNB are unsigned; give ANB its sign from the
       position of A and B relative to the N-Pog... use N-S based half planes. */
    const sna=ang3(P('S'),P('N'),P('A')), snb=ang3(P('S'),P('N'),P('B'));
    if(sna===null||snb===null) return null;
    return sna - snb;
  }
  return R;
}

/* ==========================================================================
   NORM TABLE  (value, norm, sd/range, interpretation bands)
   ========================================================================== */
const N = (name,key,unit,normTxt,lo,hi,loTxt,hiTxt,analysis,digits)=>
  ({name,key,unit:unit||'°',normTxt,lo,hi,loTxt,hiTxt,analysis,digits:digits===undefined?1:digits});

const SECTIONS = [
  {title:'1. Skeletal — sagittal', rows:[
    N('SNA','SNA','°','82 ± 2',80,84,'Maxillary retrusion','Maxillary protrusion','Steiner'),
    N('SNB','SNB','°','80 ± 2',78,82,'Mandibular retrusion','Mandibular prognathism','Steiner'),
    N('ANB','ANB','°','2 ± 2',0,4,'Class III skeletal tendency','Class II skeletal tendency','Steiner'),
    N('Wits appraisal (AO–BO)','Wits','mm','M −1 ± 2 · F 0 ± 2',-2,2,'Class III skeletal tendency','Class II skeletal tendency','Jacobson'),
    N('A to N-perpendicular','AtoNperp','mm','0 ± 2',-2,2,'Maxillary retrusion','Maxillary protrusion','McNamara'),
    N('Pog to N-perpendicular','PogToNperp','mm','−2 ± 4 (adult)',-6,2,'Mandibular retrusion','Mandibular protrusion','McNamara'),
    N('SN–Pog','SNPog','°','80 ± 3',77,83,'Retruded bony chin','Prominent bony chin','Steiner'),
    N('Facial angle (FH–NPog)','FacialAngle','°','87.8 ± 3.6',84.2,91.4,'Retrognathic mandible','Prognathic mandible','Downs'),
    N('Angle of convexity (N-A-Pog)','Convexity','°','0 ± 5',-5,5,'Concave profile (Class III)','Convex profile (Class II)','Downs'),
    N('A-B plane angle','ABPlane','°','−4.6 ± 4',-8.6,-0.6,'Increased Class II discrepancy','Class III tendency','Downs'),
    N('Cranial base N-S-Ba','NSBa','°','130 ± 6',124,136,'Reduced cranial base flexure','Increased cranial base flexure','Björk'),
    N('Co–A (effective maxilla)','CoA','mm','≈ 85–90 (adult)',82,94,'Short maxilla','Long maxilla','McNamara'),
    N('Co–Gn (effective mandible)','CoGn','mm','≈ 110–120 (adult)',105,125,'Short mandible','Long mandible','McNamara'),
    N('Maxillo-mandibular difference','MaxMandDiff','mm','25 ± 3',22,28,'Reduced differential (Class II)','Increased differential (Class III)','McNamara')
  ]},
  {title:'2. Skeletal — vertical & growth', rows:[
    N('SN–GoGn','SNGoGn','°','32 ± 5',27,37,'Horizontal growth pattern','Vertical growth pattern','Steiner'),
    N('SN–GoMe','SNGoMe','°','32 ± 5',27,37,'Horizontal growth pattern','Vertical growth pattern','Riedel'),
    N('FMA (FH–MP)','FMA','°','25 ± 5',20,30,'Deep-bite / horizontal tendency','Open-bite / vertical tendency','Tweed'),
    N('ML–NL (MP–palatal plane)','MLNL','°','27 ± 4',23,31,'Flat, hypodivergent pattern','Steep, hyperdivergent pattern','Björk'),
    N('Palatal plane–FH','PPFH','°','1 ± 3',-2,4,'Posterior maxillary rotation','Anterior maxillary rotation','Downs'),
    N('Occlusal plane–SN','OPSN','°','14 ± 3',11,17,'Flat occlusal plane','Steep occlusal plane','Steiner'),
    N('Occlusal plane–FH','OPFH','°','9.3 ± 3',6.3,12.3,'Flat occlusal plane','Steep occlusal plane','Downs'),
    N('Y-axis (FH–S-Gn)','YAxis','°','59.4 ± 3.8',55.6,63.2,'Horizontal growth direction','Vertical growth direction','Downs'),
    N('SN–S-Gn','SNGn','°','66 ± 3',63,69,'Horizontal growth direction','Vertical growth direction','Steiner'),
    N('Saddle angle N-S-Ar','NSAr','°','123 ± 5',118,128,'Anterior condylar position','Posterior condylar position','Björk/Jarabak'),
    N('Articular angle S-Ar-Go','SArGo','°','143 ± 6',137,149,'Prognathic tendency','Retrognathic tendency','Björk/Jarabak'),
    N('Gonial angle Ar-Go-Me','ArGoMe','°','130 ± 7',123,137,'Square, hypodivergent gonial form','Obtuse, hyperdivergent gonial form','Björk/Jarabak'),
    N('Björk sum','BjorkSum','°','396 ± 6',390,402,'Horizontal (counter-clockwise) rotation','Vertical (clockwise) rotation','Björk'),
    N('Upper gonial N-Go-Ar','NGoAr','°','53 ± 5',48,58,'Reduced ramus divergence','Increased ramus divergence','Jarabak'),
    N('Lower gonial N-Go-Me','NGoMe','°','73 ± 5',68,78,'Reduced corpus divergence','Increased corpus divergence','Jarabak'),
    N('Upper anterior face height N-ANS','UAFHpct','%','45 ± 2',43,47,'Reduced upper face height share','Increased upper face height share','Proportional'),
    N('Lower anterior face height ANS-Me','LAFHpct','%','55 ± 2',53,57,'Decreased lower face height','Increased lower face height','Proportional'),
    N('Jarabak ratio (S-Go / N-Me)','Jarabak','%','62–65',62,65,'Vertical / long-face growth','Horizontal / short-face growth','Jarabak'),
    N('Total anterior face height N-Me','TAFHmm','mm','≈ 120–130 (adult)',115,135,'Short total face height','Long total face height','Linear'),
    N('Posterior face height S-Go','PFHmm','mm','≈ 79–85 (adult)',75,90,'Short ramus height','Long ramus height','Linear')
  ]},
  {title:'3. Dental', rows:[
    N('U1 to SN','U1SN','°','103 ± 6',97,109,'Retroclined upper incisors','Proclined upper incisors','Steiner'),
    N('U1 to palatal plane','U1PP','°','110 ± 6',104,116,'Retroclined upper incisors','Proclined upper incisors','Björk'),
    N('U1 to N-A (angle)','U1NAang','°','22 ± 5',17,27,'Retroclined upper incisors','Proclined upper incisors','Steiner'),
    N('U1 to N-A (distance)','U1NAmm','mm','4 ± 2',2,6,'Retruded upper incisors','Protruded upper incisors','Steiner'),
    N('IMPA (L1 to MP)','IMPA','°','93 ± 7',86,100,'Retroclined lower incisors','Proclined lower incisors','Tweed'),
    N('FMIA (L1 to FH)','FMIA','°','65 ± 5',60,70,'Proclined lower incisors','Retroclined lower incisors','Tweed'),
    N('L1 to N-B (angle)','L1NBang','°','25 ± 5',20,30,'Retroclined lower incisors','Proclined lower incisors','Steiner'),
    N('L1 to N-B (distance)','L1NBmm','mm','4 ± 2',2,6,'Retruded lower incisors','Protruded lower incisors','Steiner'),
    N('Pog to N-B','PogNBmm','mm','2 ± 2',0,4,'Deficient chin prominence','Prominent chin (Holdaway)','Holdaway'),
    N('Interincisal angle','Interincisal','°','131 ± 9',122,140,'Bimaxillary proclination','Upright / retroclined incisors','Downs'),
    N('Overjet','Overjet','mm','2.5 ± 2.5',0,5,'Edge-to-edge / reverse overjet','Increased overjet','Clinical'),
    N('Overbite','Overbite','mm','2.5 ± 2',0,4.5,'Open bite','Deep bite','Clinical')
  ]},
  {title:'4. Soft tissue', rows:[
    N('Nasolabial angle','Nasolabial','°','102 ± 8',94,110,'Protrusive upper lip / acute columella','Retrusive upper lip / obtuse angle','Burstone'),
    N('Upper lip to E-plane','ULE','mm','−4 ± 2',-6,-2,'Retrusive upper lip','Protrusive upper lip','Ricketts'),
    N('Lower lip to E-plane','LLE','mm','−2 ± 2',-4,0,'Retrusive lower lip','Protrusive lower lip','Ricketts'),
    N('Soft-tissue convexity (G-Sn-Pog\')','SoftConvexity','°','12 ± 4',8,16,'Flat / concave soft profile','Convex soft profile','Burstone'),
    N('Total facial convexity (G-Pn-Pog\')','TotalConvexity','°','25 ± 5',20,30,'Reduced nasal prominence','Increased nasal prominence','Burstone'),
    N('Labiomental angle','Labiomental','°','120 ± 10',110,130,'Deep mentolabial sulcus','Shallow mentolabial sulcus','Burstone'),
    N('Z-angle (Merrifield)','ZAngle','°','75 ± 5',70,80,'Protrusive lips / convex profile','Retrusive lips / flat profile','Merrifield')
  ]},
  {title:'5. Upper lip thickness and strain', rows:[
    N('Basic upper lip thickness','ULbasic','mm','15 ± 2',13,17,'Thin upper lip','Thick upper lip','Holdaway'),
    N('Upper lip thickness at vermillion','ULverm','mm','13.5 ± 2',11.5,15.5,'Thin vermillion — lip stretched','Thick / redundant vermillion','Holdaway'),
    N('Upper lip strain (basic − vermillion)','ULstrain','mm','1 ± 2',-1,3,'Lip redundancy — suspect reduced lower face height','Upper lip strained over protrusive incisors','Holdaway')
  ]},
  {title:'6. Profile field (Schwarz)', rows:[
    N('Jaw profile field width (Pn to Po)','SchwarzField','mm','field reference',0,999,'—','—','Schwarz',1),
    N('Subnasale to nasion perpendicular','SchwarzSn','mm','0 ± ⅓ field',-5,5,'Retroface — midface set back','Anteface — midface set forward','Schwarz'),
    N('Chin inclination within the field','SchwarzPog','mm','0 ± ⅓ field',-5,5,'Profile slants backwards','Profile slants forwards','Schwarz')
  ]},
  {title:'7. Arnett — projections to true vertical', rows:[
    N('Glabella','tvlG','mm','F −8.5 · M −8.0',-11,-6,'Prominent forehead','Sloping forehead','Arnett'),
    N('Orbital rim','tvlOR','mm','F −18.7 · M −22.4',-25,-17,'Prominent orbital rim','Depressed orbital rim','Arnett'),
    N('Cheekbone','tvlCB','mm','F −20.6 · M −25.2',-29,-18,'Prominent cheekbone','Depressed cheekbone','Arnett'),
    N('Subpupil','tvlSP','mm','F −14.8 · M −18.4',-20,-13,'Prominent subpupil','Depressed subpupil','Arnett'),
    N('Alar base','tvlAB','mm','F −12.9 · M −15.0',-17,-12,'Prominent alar base','Depressed alar base','Arnett'),
    N('Nasal projection','tvlNP','mm','F 16.0 · M 17.4',15,19,'Short nose','Long nose','Arnett'),
    N('Soft tissue A point','tvlA','mm','F −0.1 · M −0.3',-1.5,1.5,'Retruded soft A','Protruded soft A','Arnett'),
    N('Upper lip anterior','tvlULA','mm','F 3.7 · M 3.3',2,5,'Retrusive upper lip','Protrusive upper lip','Arnett'),
    N('Maxillary incisor tip','tvlMx1','mm','F −9.2 · M −12.1',-14,-7,'Protruded upper incisor','Retruded upper incisor','Arnett'),
    N('Mandibular incisor tip','tvlMd1','mm','F −12.4 · M −15.4',-18,-10,'Protruded lower incisor','Retruded lower incisor','Arnett'),
    N('Lower lip anterior','tvlLLA','mm','F 1.9 · M 1.0',-1,3.5,'Retrusive lower lip','Protrusive lower lip','Arnett'),
    N('Soft tissue B point','tvlB','mm','F −5.3 · M −7.1',-9,-4,'Protruded soft B','Retruded soft B','Arnett'),
    N("Pogonion'",'tvlPog','mm','F −2.6 · M −3.5',-5.5,-0.5,'Prominent chin','Retruded chin','Arnett')
  ]},
  {title:'8. Arnett — facial harmony', rows:[
    N("Md1 to Pogonion'",'harMd1Pog','mm','F 9.8 · M 11.9',7,15,'Procumbent lower incisor or prominent chin','Upright lower incisor or deficient chin','Arnett'),
    N("Lower lip to Pogonion'",'harLLAPog','mm','F 4.5 · M 4.4',2,7,'Flat lower lip / prominent chin','Everted lower lip / weak chin','Arnett'),
    N("B' to Pogonion'",'harBPog','mm','F 2.7 · M 3.6',1.5,5,'Shallow labiomental fold','Deep labiomental fold','Arnett'),
    N("Subnasale to Pogonion'",'harSnPog','mm','F 3.2 · M 4.0',1,6,'Chin ahead of the maxillary base','Chin behind the maxillary base','Arnett'),
    N("A' to B'",'harAB','mm','F 5.2 · M 6.8',3.5,8.5,'Class III interjaw tendency','Class II interjaw tendency','Arnett'),
    N('Upper lip to lower lip','harULLL','mm','F 1.8 · M 2.3',0.5,3.5,'Lower lip ahead of upper','Upper lip well ahead of lower','Arnett'),
    N("Orbital rim to A'",'harORA','mm','F 18.5 · M 22.1',15,25,'Midface deficient relative to orbit','Midface prominent relative to orbit','Arnett'),
    N("Orbital rim to Pogonion'",'harORPog','mm','F 16.0 · M 18.9',13,22,'Chin deficient relative to orbit','Chin prominent relative to orbit','Arnett'),
    N("Glabella to A'",'harGA','mm','F 8.4 · M 7.8',5,11,'Maxilla retrusive to forehead','Maxilla protrusive to forehead','Arnett'),
    N("Glabella to Pogonion'",'harGPog','mm','F 5.9 · M 4.6',2,9,'Chin retrusive to forehead','Chin protrusive to forehead','Arnett'),
    N("Facial angle (G'-Sn-Pog')",'arnettFacial','°','169.3 ± 3.3',166,173,'Convex total profile','Concave total profile','Arnett')
  ]}
];

/* ==========================================================================
   NORM PACKS
   ==========================================================================
   A pack supplies replacement {normTxt, lo, hi} for individual parameters.
   Anything a pack does not override falls back to the composite default, and
   the report marks every substituted row, so it is always visible whether a
   value was judged against pack data or against the default series.
   Built-in packs carry only entries with a published basis; population-specific
   values belong in the editable "Custom clinic" pack. */
const CUSTOM_NORM_KEY = 'inkd-cca-normpack-custom-v1';
const NORM_PACKS = {
  default: {label:'Composite default',
    note:'Classic reference series (Steiner, Downs, Tweed, Ricketts, Bjork/Jarabak, McNamara, Burstone). Predominantly North-American and European adult samples.',
    o:{}},
  adult_male: {label:'Adult male',
    note:'Jacobson\u2019s male Wits value plus Arnett\u2019s male soft-tissue norms (true-vertical projections, harmony values, upper lip thickness, nasolabial angle). Everything else falls back to the composite default.',
    o:{Wits:{normTxt:'\u22121 \u00b1 2', lo:-3, hi:1}, tvlG:{normTxt:'\u22128.0 \u00b1 2.5', lo:-10.5, hi:-5.5}, tvlOR:{normTxt:'\u221222.4 \u00b1 2.7', lo:-25.1, hi:-19.7}, tvlCB:{normTxt:'\u221225.2 \u00b1 4.0', lo:-29.2, hi:-21.2}, tvlSP:{normTxt:'\u221218.4 \u00b1 1.9', lo:-20.3, hi:-16.5}, tvlAB:{normTxt:'\u221215.0 \u00b1 1.7', lo:-16.7, hi:-13.3}, tvlNP:{normTxt:'17.4 \u00b1 1.7', lo:15.7, hi:19.1}, tvlA:{normTxt:'\u22120.3 \u00b1 1.0', lo:-1.3, hi:0.7}, tvlULA:{normTxt:'3.3 \u00b1 1.7', lo:1.6, hi:5.0}, tvlMx1:{normTxt:'\u221212.1 \u00b1 1.8', lo:-13.9, hi:-10.3}, tvlMd1:{normTxt:'\u221215.4 \u00b1 1.9', lo:-17.3, hi:-13.5}, tvlLLA:{normTxt:'1.0 \u00b1 2.2', lo:-1.2, hi:3.2}, tvlB:{normTxt:'\u22127.1 \u00b1 1.6', lo:-8.7, hi:-5.5}, tvlPog:{normTxt:'\u22123.5 \u00b1 1.8', lo:-5.3, hi:-1.7}, harMd1Pog:{normTxt:'11.9 \u00b1 2.8', lo:9.1, hi:14.7}, harLLAPog:{normTxt:'4.4 \u00b1 2.5', lo:1.9, hi:6.9}, harBPog:{normTxt:'3.6 \u00b1 1.3', lo:2.3, hi:4.9}, harSnPog:{normTxt:'4.0 \u00b1 1.7', lo:2.3, hi:5.7}, harAB:{normTxt:'6.8 \u00b1 1.5', lo:5.3, hi:8.3}, harULLL:{normTxt:'2.3 \u00b1 1.2', lo:1.1, hi:3.5}, harORA:{normTxt:'22.1 \u00b1 3.0', lo:19.1, hi:25.1}, harORPog:{normTxt:'18.9 \u00b1 2.8', lo:16.1, hi:21.7}, harGA:{normTxt:'7.8 \u00b1 2.8', lo:5.0, hi:10.6}, harGPog:{normTxt:'4.6 \u00b1 2.2', lo:2.4, hi:6.8}, arnettFacial:{normTxt:'169.4 \u00b1 3.2', lo:166.2, hi:172.6}, ULbasic:{normTxt:'14.8 \u00b1 1.4', lo:13.4, hi:16.2}, Nasolabial:{normTxt:'106.4 \u00b1 7.7', lo:98.7, hi:114.1}}},
  adult_female: {label:'Adult female',
    note:'Jacobson\u2019s female Wits value plus Arnett\u2019s female soft-tissue norms (true-vertical projections, harmony values, upper lip thickness, nasolabial angle). Everything else falls back to the composite default.',
    o:{Wits:{normTxt:'0 \u00b1 2', lo:-2, hi:2}, tvlG:{normTxt:'\u22128.5 \u00b1 2.4', lo:-10.9, hi:-6.1}, tvlOR:{normTxt:'\u221218.7 \u00b1 2.0', lo:-20.7, hi:-16.7}, tvlCB:{normTxt:'\u221220.6 \u00b1 2.4', lo:-23.0, hi:-18.2}, tvlSP:{normTxt:'\u221214.8 \u00b1 2.1', lo:-16.9, hi:-12.7}, tvlAB:{normTxt:'\u221212.9 \u00b1 1.1', lo:-14.0, hi:-11.8}, tvlNP:{normTxt:'16.0 \u00b1 1.4', lo:14.6, hi:17.4}, tvlA:{normTxt:'\u22120.1 \u00b1 1.0', lo:-1.1, hi:0.9}, tvlULA:{normTxt:'3.7 \u00b1 1.2', lo:2.5, hi:4.9}, tvlMx1:{normTxt:'\u22129.2 \u00b1 2.2', lo:-11.4, hi:-7.0}, tvlMd1:{normTxt:'\u221212.4 \u00b1 2.2', lo:-14.6, hi:-10.2}, tvlLLA:{normTxt:'1.9 \u00b1 1.4', lo:0.5, hi:3.3}, tvlB:{normTxt:'\u22125.3 \u00b1 1.5', lo:-6.8, hi:-3.8}, tvlPog:{normTxt:'\u22122.6 \u00b1 1.9', lo:-4.5, hi:-0.7}, harMd1Pog:{normTxt:'9.8 \u00b1 2.6', lo:7.2, hi:12.4}, harLLAPog:{normTxt:'4.5 \u00b1 2.1', lo:2.4, hi:6.6}, harBPog:{normTxt:'2.7 \u00b1 1.1', lo:1.6, hi:3.8}, harSnPog:{normTxt:'3.2 \u00b1 1.9', lo:1.3, hi:5.1}, harAB:{normTxt:'5.2 \u00b1 1.6', lo:3.6, hi:6.8}, harULLL:{normTxt:'1.8 \u00b1 1.0', lo:0.8, hi:2.8}, harORA:{normTxt:'18.5 \u00b1 2.3', lo:16.2, hi:20.8}, harORPog:{normTxt:'16.0 \u00b1 2.6', lo:13.4, hi:18.6}, harGA:{normTxt:'8.4 \u00b1 2.7', lo:5.7, hi:11.1}, harGPog:{normTxt:'5.9 \u00b1 2.3', lo:3.6, hi:8.2}, arnettFacial:{normTxt:'169.3 \u00b1 3.4', lo:165.9, hi:172.7}, ULbasic:{normTxt:'12.6 \u00b1 1.8', lo:10.8, hi:14.4}, Nasolabial:{normTxt:'103.5 \u00b1 6.8', lo:96.7, hi:110.3}}},
  custom: {label:'Custom clinic',
    note:'Your own population values. Nothing is pre-filled \u2014 any parameter you have not entered falls back to the composite default.',
    o:{}}
};
let normPack = 'default';
function customNorms(){ try{ return JSON.parse(localStorage.getItem(CUSTOM_NORM_KEY)||'{}')||{}; }catch(_){ return {}; } }
function saveCustomNorms(o){ try{ localStorage.setItem(CUSTOM_NORM_KEY, JSON.stringify(o)); }catch(_){} }
function packMeta(){ return NORM_PACKS[normPack] || NORM_PACKS.default; }
function packOverrides(){ return normPack==='custom' ? customNorms() : (packMeta().o||{}); }
/* Effective row = base row with any pack override applied. */
function eff(row){
  if(!row) return row;
  const ov = packOverrides()[row.key];
  if(!ov) return row;
  const lo = (ov.lo===undefined||ov.lo===null||ov.lo==='') ? row.lo : +ov.lo;
  const hi = (ov.hi===undefined||ov.hi===null||ov.hi==='') ? row.hi : +ov.hi;
  if(!isFinite(lo) || !isFinite(hi) || hi<lo) return row;
  return Object.assign({}, row, {lo, hi, normTxt: ov.normTxt || (lo+' to '+hi), _adj:true});
}
function NLO(key){ const r=eff(rowFor(key)); return r?r.lo:null; }
function NHI(key){ const r=eff(rowFor(key)); return r?r.hi:null; }
function packAdjustedKeys(){ return Object.keys(packOverrides()); }

/* ==========================================================================
   TRACING DEFINITIONS
   ========================================================================== */
const TRACES = [
  {id:'sn',   grp:'Skeletal', label:'S–N (anterior cranial base)', pts:['S','N'], color:'#7fd1ff', w:1.6},
  {id:'ban',  grp:'Skeletal', label:'Ba–N', pts:['Ba','N'], color:'#7fd1ff', w:1.2, dash:'5 4'},
  {id:'sar',  grp:'Skeletal', label:'S–Ar / Ar–Go (ramus)', multi:[['S','Ar'],['Ar','Go']], color:'#9ad7ff', w:1.4},
  {id:'fh',   grp:'Skeletal', label:'Po–Or (Frankfort horizontal)', pts:['Po','Or'], color:'#ffd166', w:1.6, extend:0.35},
  {id:'pp',   grp:'Skeletal', label:'ANS–PNS (palatal plane)', pts:['ANS','PNS'], color:'#ffb703', w:1.6, extend:0.25},
  {id:'mp',   grp:'Skeletal', label:'Go–Me (mandibular plane)', pts:['Go','Me'], color:'#ff9f5a', w:1.6, extend:0.2},
  {id:'gogn', grp:'Skeletal', label:'Go–Gn', pts:['Go','Gn'], color:'#ff7f50', w:1.2, dash:'6 4'},
  {id:'na',   grp:'Skeletal', label:'N–A', pts:['N','A'], color:'#c8e06a', w:1.3},
  {id:'nb',   grp:'Skeletal', label:'N–B', pts:['N','B'], color:'#a8d94f', w:1.3},
  {id:'npog', grp:'Skeletal', label:"N–Pog (facial plane)", pts:['N','Pog'], color:'#8fd14f', w:1.3},
  {id:'nperp',grp:'Skeletal', label:'N-perpendicular to FH', special:'nperp', color:'#e0e0e0', w:1.1, dash:'4 4'},
  {id:'ygn',  grp:'Skeletal', label:'S–Gn (Y-axis)', pts:['S','Gn'], color:'#bdb2ff', w:1.2, dash:'6 3'},
  {id:'sgo',  grp:'Skeletal', label:'S–Go (posterior face height)', pts:['S','Go'], color:'#b8c0ff', w:1.1, dash:'3 3'},
  {id:'nme',  grp:'Skeletal', label:'N–Me (anterior face height)', pts:['N','Me'], color:'#b8c0ff', w:1.1, dash:'3 3'},
  {id:'ab',   grp:'Skeletal', label:'A–B plane', pts:['A','B'], color:'#d0f4de', w:1.1, dash:'5 3'},
  {id:'coa',  grp:'Skeletal', label:'Co–A / Co–Gn', multi:[['Co','A'],['Co','Gn']], color:'#9be15d', w:1.1, dash:'2 3'},

  {id:'u1',   grp:'Dental', label:'U1 long axis', pts:['U1a','U1i'], color:'#4fc3f7', w:1.6, extend:0.15},
  {id:'l1',   grp:'Dental', label:'L1 long axis', pts:['L1a','L1i'], color:'#4dd0e1', w:1.6, extend:0.15},
  {id:'op',   grp:'Dental', label:'Occlusal plane', pts:['OcA','OcP'], color:'#26c6da', w:1.6, extend:0.3},
  {id:'wits', grp:'Dental', label:'Wits perpendiculars', special:'wits', color:'#80deea', w:1.1, dash:'3 3'},

  {id:'ep',   grp:'Soft tissue', label:"E-plane (Pn–Pog')", pts:['Pn',"Pog'"], color:'#ff8fb1', w:1.5, extend:0.15},
  {id:'sncm', grp:'Soft tissue', label:'Cm–Sn–UL (nasolabial)', multi:[['Cm','Sn'],['Sn','UL']], color:'#ffa6c1', w:1.3},
  {id:'gsn',  grp:'Soft tissue', label:"G–Sn–Pog' (convexity)", multi:[['G','Sn'],['Sn',"Pog'"]], color:'#ffc2d1', w:1.2},
  {id:'lmf',  grp:'Soft tissue', label:"LL–Si–Pog' (labiomental)", multi:[['LL','Si'],['Si',"Pog'"]], color:'#ffd6e0', w:1.2},
  {id:'prof', grp:'Soft tissue', label:'Soft-tissue profile outline', multi:[['G','Pn'],['Pn','Cm'],['Cm','Sn'],['Sn','UL'],['UL','LL'],['LL','Si'],['Si',"Pog'"]], color:'#ff7096', w:1.1, dash:'4 3'}
];
const traceOn = {}; TRACES.forEach(t=>traceOn[t.id]=true);

/* Angle arcs drawn when their landmarks and the parent trace exist */
const ARCS = [
  {id:'sna', key:'SNA', at:'N', v1:['N','S'], v2:['N','A'], need:['S','N','A'], color:'#c8e06a'},
  {id:'snb', key:'SNB', at:'N', v1:['N','S'], v2:['N','B'], need:['S','N','B'], color:'#a8d94f'},
  {id:'nsar',key:'NSAr', at:'S', v1:['S','N'], v2:['S','Ar'], need:['N','S','Ar'], color:'#9ad7ff'},
  {id:'sargo',key:'SArGo', at:'Ar', v1:['Ar','S'], v2:['Ar','Go'], need:['S','Ar','Go'], color:'#9ad7ff'},
  {id:'argome',key:'ArGoMe', at:'Go', v1:['Go','Ar'], v2:['Go','Me'], need:['Ar','Go','Me'], color:'#ff9f5a'},
  {id:'impa',key:'IMPA', at:null, lines:[['Go','Me'],['L1a','L1i']], dirs:[['Go','Me'],['L1a','L1i']], need:['Go','Me','L1a','L1i'], color:'#4dd0e1'},
  {id:'u1sn',key:'U1SN', at:null, lines:[['S','N'],['U1a','U1i']], dirs:[['N','S'],['U1a','U1i']], need:['S','N','U1a','U1i'], color:'#4fc3f7'},
  {id:'fma', key:'FMA', at:null, lines:[['Po','Or'],['Go','Me']], need:['Po','Or','Go','Me'], color:'#ffd166'},
  {id:'ii',  key:'Interincisal', at:null, lines:[['U1a','U1i'],['L1a','L1i']], dirs:[['U1i','U1a'],['L1i','L1a']], need:['U1a','U1i','L1a','L1i'], color:'#80deea'},
  {id:'nla', key:'Nasolabial', at:'Sn', v1:['Sn','Cm'], v2:['Sn','UL'], need:['Cm','Sn','UL'], color:'#ffa6c1'},
  {id:'lma', key:'Labiomental', at:'Si', v1:['Si','LL'], v2:['Si',"Pog'"], need:['LL','Si',"Pog'"], color:'#ffd6e0'},
  {id:'cvx', key:'SoftConvexity', at:'Sn', v1:['Sn','G'], v2:['Sn',"Pog'"], need:['G','Sn',"Pog'"], color:'#ffc2d1'}
];

/* ==========================================================================
   VIEW
   ========================================================================== */
function k(){ return viewBox.width/base.w; }        // zoom factor (smaller = zoomed in)
function updateViewBox(){
  svg.setAttribute('viewBox', `${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`);
  viewMeta.textContent = Math.round(base.w/viewBox.width*100)+'%';
  rescaleMarkers();
}
function zoomAt(factor, cx, cy){
  const nw = Math.max(base.w*0.05, Math.min(base.w*4, viewBox.width*factor));
  const nh = nw*(viewBox.height/viewBox.width);
  if(cx===undefined){ cx=viewBox.x+viewBox.width/2; cy=viewBox.y+viewBox.height/2; }
  viewBox.x = cx - (cx-viewBox.x)*(nw/viewBox.width);
  viewBox.y = cy - (cy-viewBox.y)*(nh/viewBox.height);
  viewBox.width=nw; viewBox.height=nh;
  updateViewBox();
}
function resetView(){ viewBox={x:0,y:0,width:base.w,height:base.h}; updateViewBox(); }
function toSvg(evt){
  const p=svg.createSVGPoint(); p.x=evt.clientX; p.y=evt.clientY;
  return p.matrixTransform(svg.getScreenCTM().inverse());
}

/* ==========================================================================
   MARKERS
   ========================================================================== */
function markerEls(key){ return markerLayer.querySelector(`[data-lm="${CSS.escape(key)}"]`); }

function renderMarkers(){
  markerLayer.innerHTML='';
  LM.forEach(def=>{
    const p = pts[def.k]; if(!p) return;
    const g = document.createElementNS('http://www.w3.org/2000/svg','g');
    g.setAttribute('class','lm-group'); g.dataset.lm=def.k;
    g.setAttribute('opacity', markerOpacity);
    const halo=el('circle',{class:'lm-halo'});
    const t1=el('line',{class:'lm-tick'}), t2=el('line',{class:'lm-tick'});
    const core=el('circle',{class:'lm-core', fill:GROUPCOLORS[def.g]});
    const hit=el('circle',{class:'lm-hit'});
    const lbl=el('text',{class:'lm-label', fill:GROUPCOLORS[def.g]});
    g.append(halo,t1,t2,core,hit,lbl);
    markerLayer.appendChild(g);
  });
  rescaleMarkers();
  highlightSelected();
}
function el(tag,attrs){ const e=document.createElementNS('http://www.w3.org/2000/svg',tag); for(const a in attrs) e.setAttribute(a,attrs[a]); return e; }

/** keep markers a constant apparent size regardless of zoom */
function rescaleMarkers(){
  const s = k();
  const R = 6.5*s, r = 1.7*s, tick = 3.4*s, fs = 10.5*s;
  markerLayer.querySelectorAll('.lm-group').forEach(g=>{
    const key=g.dataset.lm, p=pts[key], def=LMBY[key]; if(!p) return;
    g.querySelector('.lm-halo').setAttribute('cx',p.x);
    g.querySelector('.lm-halo').setAttribute('cy',p.y);
    g.querySelector('.lm-halo').setAttribute('r',R);
    g.querySelector('.lm-halo').setAttribute('stroke-width',0.9*s);
    const [t1,t2]=g.querySelectorAll('.lm-tick');
    t1.setAttribute('x1',p.x-tick); t1.setAttribute('x2',p.x-r*1.6); t1.setAttribute('y1',p.y); t1.setAttribute('y2',p.y);
    t2.setAttribute('x1',p.x+r*1.6); t2.setAttribute('x2',p.x+tick); t2.setAttribute('y1',p.y); t2.setAttribute('y2',p.y);
    t1.setAttribute('stroke-width',0.8*s); t2.setAttribute('stroke-width',0.8*s);
    const core=g.querySelector('.lm-core');
    core.setAttribute('cx',p.x); core.setAttribute('cy',p.y); core.setAttribute('r',r); core.setAttribute('stroke-width',0.5*s);
    const hit=g.querySelector('.lm-hit');
    hit.setAttribute('cx',p.x); hit.setAttribute('cy',p.y); hit.setAttribute('r',Math.max(R*1.6, 11*s));
    const lbl=g.querySelector('.lm-label');
    const off = labelOffset(key, R*1.25);
    lbl.setAttribute('x', p.x+off.x); lbl.setAttribute('y', p.y+off.y);
    lbl.setAttribute('text-anchor', off.x<0?'end':'start');
    lbl.setAttribute('font-size', fs);
    lbl.setAttribute('stroke-width', 2.2*s);
    const lm = (layers.labels && !peek) ? labelMode : 'none';
    lbl.textContent = lm==='none' ? '' : (lm==='full' ? def.n.replace(/\s*\(.*\)/,'') : def.a);
    lbl.style.display = lm==='none' ? 'none' : '';
  });
}
/** simple collision-aware label placement: try 4 offsets, pick least crowded */
function labelOffset(key, d){
  const p=pts[key]; const cand=[{x:d,y:-d*0.55},{x:-d,y:-d*0.55},{x:d,y:d*1.05},{x:-d,y:d*1.05}];
  let best=cand[0], bestScore=-Infinity;
  cand.forEach(c=>{
    const q={x:p.x+c.x,y:p.y+c.y}; let score=0;
    for(const other in pts){ if(other===key) continue; score -= 1/(1+dist(q,pts[other])); }
    if(score>bestScore){bestScore=score;best=c;}
  });
  return best;
}
function highlightSelected(){
  const key = LM[current] && LM[current].k;
  markerLayer.querySelectorAll('.lm-group').forEach(g=>g.classList.toggle('selected', g.dataset.lm===key));
}

/* ==========================================================================
   TRACING RENDER
   ========================================================================== */
function extendLine(A,B,frac){
  const d=sub(B,A);
  return [{x:A.x-d.x*frac, y:A.y-d.y*frac},{x:B.x+d.x*frac, y:B.y+d.y*frac}];
}
function renderTracing(){
  traceLayer.innerHTML='';
  if(peek || !layers.tracing) return;
  if(!tracingVisible()) return;
  const s=k();
  const seg=(p1,p2,t)=>{
    const l=el('line',{class:'trace-line', x1:p1.x,y1:p1.y,x2:p2.x,y2:p2.y,
      stroke:t.color, 'stroke-width':(t.w||1.3)*s});
    if(t.dash) l.setAttribute('stroke-dasharray', t.dash.split(' ').map(v=>+v*s).join(' '));
    traceLayer.appendChild(l);
  };
  TRACES.forEach(t=>{
    if(!traceOn[t.id]) return;
    if(t.special==='nperp'){
      if(!has('N','Po','Or')) return;
      const fh=norm(sub(P('Or'),P('Po')));
      const L=base.h*0.9;
      seg({x:P('N').x + fh.y*L*0.15, y:P('N').y - fh.x*L*0.15},
          {x:P('N').x - fh.y*L, y:P('N').y + fh.x*L}, t);
      return;
    }
    if(t.special==='wits'){
      if(!has('A','B','OcA','OcP')) return;
      seg(P('A'), projOnLine(P('A'),P('OcA'),P('OcP')), t);
      seg(P('B'), projOnLine(P('B'),P('OcA'),P('OcP')), t);
      return;
    }
    const pairs = t.multi || [t.pts];
    pairs.forEach(pair=>{
      if(!has(pair[0],pair[1])) return;
      let a=P(pair[0]), b=P(pair[1]);
      if(t.extend){ const e=extendLine(a,b,t.extend); a=e[0]; b=e[1]; }
      seg(a,b,t);
    });
  });
  if($('showArcs').checked && results) renderArcs();
}
function renderArcs(){
  const s=k();
  ARCS.forEach(arc=>{
    const val = results[arc.key];
    if(val===null||val===undefined||Number.isNaN(val)) return;
    if(!arc.need.every(kk=>pts[kk])) return;
    let vertex, d1, d2;
    if(arc.at){
      vertex=P(arc.at);
      d1=norm(sub(P(arc.v1[1]),P(arc.v1[0])));
      d2=norm(sub(P(arc.v2[1]),P(arc.v2[0])));
    } else {
      const [l1,l2]=arc.lines;
      vertex=intersect(P(l1[0]),P(l1[1]),P(l2[0]),P(l2[1]));
      if(!vertex) return;
      if(arc.dirs){
        d1=norm(sub(P(arc.dirs[0][1]),P(arc.dirs[0][0])));
        d2=norm(sub(P(arc.dirs[1][1]),P(arc.dirs[1][0])));
      } else {
        d1=norm(sub(P(l1[1]),P(l1[0])));
        d2=norm(sub(P(l2[1]),P(l2[0])));
        if(dot(d1,d2)<0) d2={x:-d2.x,y:-d2.y};
      }
    }
    if(vertex.x<viewBox.x-base.w || vertex.x>viewBox.x+viewBox.width+base.w) return;
    const r = 26*s;
    let a1=Math.atan2(d1.y,d1.x), a2=Math.atan2(d2.y,d2.x);
    while(a2-a1>Math.PI) a2-=2*Math.PI;
    while(a2-a1<-Math.PI) a2+=2*Math.PI;
    const large = Math.abs(a2-a1)>Math.PI?1:0, sweep = a2>a1?1:0;
    const p1={x:vertex.x+r*Math.cos(a1), y:vertex.y+r*Math.sin(a1)};
    const p2={x:vertex.x+r*Math.cos(a2), y:vertex.y+r*Math.sin(a2)};
    traceLayer.appendChild(el('path',{class:'trace-arc', d:`M ${p1.x} ${p1.y} A ${r} ${r} 0 ${large} ${sweep} ${p2.x} ${p2.y}`,
      stroke:arc.color, 'stroke-width':1.2*s, fill:'none'}));
    const am=(a1+a2)/2, lp={x:vertex.x+(r+9*s)*Math.cos(am), y:vertex.y+(r+9*s)*Math.sin(am)};
    const tx=el('text',{class:'trace-label', x:lp.x, y:lp.y, fill:arc.color,
      'font-size':9.5*s, 'stroke-width':2.2*s, 'text-anchor':'middle'});
    tx.textContent = val.toFixed(1)+'°';
    traceLayer.appendChild(tx);
  });
}

/* ==========================================================================
   HISTORY (undo / redo across points, outline and regions)
   ========================================================================== */
function snapshot(){ return JSON.stringify({pts, order, regions, softPts, editUID}); }
function pushHistory(){
  history.push(snapshot());
  if(history.length>80) history.shift();
  future.length=0;
  scheduleAutosave();
}
function applySnapshot(str){
  const d=JSON.parse(str);
  pts=d.pts||{}; order=d.order||[]; regions=d.regions||[]; softPts=d.softPts||[]; editUID=d.editUID||null;
  regionUID = regions.reduce((m,x)=>Math.max(m,x.uid||0),0)+1;
  buildRegionList(); renderMarkers(); renderTracing(); renderVTO(); updateStatus(); updateSoftInfo();
  scheduleVTO();
}
function undo(){ if(!history.length) return; future.push(snapshot()); applySnapshot(history.pop()); }
function redo(){ if(!future.length) return; history.push(snapshot()); applySnapshot(future.pop()); }

/* ==========================================================================
   PLACEMENT / INTERACTION
   ========================================================================== */
function place(key,x,y,record){
  const isNew = !pts[key];
  if(record!==false) pushHistory();
  pts[key]={x,y};
  if(record!==false && isNew) order.push(key);
  renderMarkers(); renderTracing(); updateStatus(); renderVTO(); scheduleVTO();
}
function removePoint(key){
  pushHistory();
  delete pts[key];
  order = order.filter(o=>o!==key);
  renderMarkers(); renderTracing(); updateStatus(); renderVTO(); scheduleVTO();
}
function nextUnplaced(from){
  for(let i=from;i<LM.length;i++) if(!pts[LM[i].k]) return i;
  for(let i=0;i<LM.length;i++) if(!pts[LM[i].k]) return i;
  return Math.min(from, LM.length-1);
}
function setCurrent(i){
  current=Math.max(0,Math.min(LM.length-1,i));
  select.value=LM[current].k;
  updateStatus(); highlightSelected();
  const row=statusDiv.querySelector('.lm-row.active');
  if(row && row.scrollIntoView) row.scrollIntoView({block:'nearest'});
  syncModeChip(); syncNudgePad();
}
/* During placement the chip should say which landmark is armed and where it
   sits anatomically. "Click to place the selected landmark" told the operator
   nothing they did not already know. */
function syncModeChip(){
  const chip=$('modeChip'); if(!chip) return;
  const l=LM[current];
  if(mode==='place' && l){
    chip.innerHTML = `<strong>${l.a}</strong> — ${l.n}<span class="chipdef">${l.d}</span>`;
  } else {
    chip.textContent = MODE_TEXT[mode] || MODE_TEXT.idle;
  }
}

let panning=null;
function panStart(evt,c){ panning={x:c.x,y:c.y}; svg.setPointerCapture(evt.pointerId); }


/* pinch */
let pinch=null;
let pinchMid=null;
function touchMid(e){
  const p=svg.createSVGPoint();
  p.x=(e.touches[0].clientX+e.touches[1].clientX)/2;
  p.y=(e.touches[0].clientY+e.touches[1].clientY)/2;
  return p.matrixTransform(svg.getScreenCTM().inverse());
}
svg.addEventListener('touchstart', e=>{
  if(e.touches.length===2){
    pinch=touchDist(e); pinchMid=touchMid(e);
    pendingTap=null; dragKey=null; dragVertex=null; dragRegion=null;
    clearTimeout(lpTimer); lpTimer=null;
  }
}, {passive:true});
svg.addEventListener('touchmove', e=>{
  if(e.touches.length===2 && pinch){
    e.preventDefault();
    const d=touchDist(e), mid=touchMid(e);
    zoomAt(pinch/d, pinchMid.x, pinchMid.y);
    const mid2=touchMid(e);                       // two-finger drag pans the film
    viewBox.x -= (mid2.x-pinchMid.x); viewBox.y -= (mid2.y-pinchMid.y);
    updateViewBox();
    pinch=d; pinchMid=touchMid(e);
  }
},{passive:false});
svg.addEventListener('touchend', ()=>{pinch=null; pinchMid=null;});
function touchDist(e){ return Math.hypot(e.touches[0].clientX-e.touches[1].clientX, e.touches[0].clientY-e.touches[1].clientY); }

/* tooltip on markers */
svg.addEventListener('pointerover', evt=>{
  const g = evt.target.closest && evt.target.closest('.lm-group');
  if(!g) return;
  const def = LMBY[g.dataset.lm]; if(!def) return;
  tooltip.innerHTML = `<strong>${def.a} — ${def.n}</strong>${def.d}`;
  tooltip.style.opacity='1';
  const wrap = svg.parentElement.getBoundingClientRect();
  const r = g.getBoundingClientRect();
  let left = r.left - wrap.left + r.width + 10;
  let top = r.top - wrap.top - 6;
  if(left + 250 > wrap.width) left = Math.max(6, r.left-wrap.left-260);
  tooltip.style.left=left+'px'; tooltip.style.top=Math.max(4,top)+'px';
});
svg.addEventListener('pointerout', evt=>{ if(evt.target.closest && evt.target.closest('.lm-group')) hideTip(); });
function hideTip(){ tooltip.style.opacity='0'; }

/* --------------------------------------------------------------------------
   Nudging.
   A burst of arrow presses is one undo step, not twenty, so Ctrl+Z returns the
   point to where it was before the burst rather than unwinding it pixel by
   pixel. The burst also has to reach autosave, which it previously did not. */
let nudgeTimer=null, nudgeOpen=false;
function beginNudge(){ if(!nudgeOpen){ pushHistory(); nudgeOpen=true; } }
function endNudge(){
  clearTimeout(nudgeTimer);
  nudgeTimer=setTimeout(()=>{ nudgeOpen=false; scheduleAutosave(); updateStatus(); }, 600);
}
/* Arrow keys are keyboard-only, which left tablets with no way to refine a
   point at all. This pad gives touch users the same sub-pixel control. */
function nudgeBy(dx,dy){
  const key=LM[current].k; if(!pts[key]) return;
  const mult = $('nudgeCoarse') && $('nudgeCoarse').getAttribute('aria-pressed')==='true' ? 10 : 1;
  const step = 0.5*k()*mult;
  beginNudge();
  pts[key].x += dx*step; pts[key].y += dy*step;
  rescaleMarkers(); renderTracing(); endNudge();
}
function syncNudgePad(){
  const pad=$('nudgePad'); if(!pad) return;
  const key=LM[current] && LM[current].k;
  pad.classList.toggle('show', mode==='place' && !!key && !!pts[key]);
}

/* keyboard */
document.addEventListener('keydown', e=>{
  if(/input|select|textarea/i.test(e.target.tagName)) return;
  const key=LM[current].k;
  const step = e.shiftKey ? 5*k() : 0.5*k();
  if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key) && pts[key]){
    e.preventDefault();
    beginNudge();
    if(e.key==='ArrowLeft') pts[key].x-=step;
    if(e.key==='ArrowRight') pts[key].x+=step;
    if(e.key==='ArrowUp') pts[key].y-=step;
    if(e.key==='ArrowDown') pts[key].y+=step;
    rescaleMarkers(); renderTracing(); endNudge();
  } else if(e.key==='Enter'){
    if(mode==='region'){ e.preventDefault(); regionFinish(); return; }
    if(mode==='soft'){ e.preventDefault(); softFinish(); return; }
    setCurrent(nextUnplaced(current+1));
  }
  else if(e.key==='Backspace'){ if(pts[key]){ e.preventDefault(); removePoint(key);} }
});

/* v4 keys: peek, space-pan, undo / redo, escape */
document.addEventListener('keydown', e=>{
  if(/input|select|textarea/i.test(e.target.tagName)) return;
  if((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='z'){ e.preventDefault(); e.shiftKey?redo():undo(); return; }
  if((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='y'){ e.preventDefault(); redo(); return; }
  if(e.key==='h'||e.key==='H'){ if(!peek){ peek=true; applyLayers(); } return; }
  if(e.key===' '){ if(!panMode){ e.preventDefault(); setPanMode(true, true); } return; }
  if(e.key==='Escape'){
    if(mode==='region'){ regionDraft=null; drawSnapHot=false; setMode('idle'); renderVTO(); }
    else if(mode==='soft'||mode==='softedit'){ softFinish(); }
    else if(mode==='place'){ setMode('idle'); }
    else if(editUID!==null){ editUID=null; buildRegionList(); renderVTO(); }
  }
  /* backspace while drafting removes the last point instead of the last landmark */
  if(e.key==='Backspace' && mode==='region' && regionDraft && regionDraft.length){
    e.preventDefault(); regionDraft.pop(); renderVTO(); return;
  }
  if((e.key==='Delete'||e.key==='Backspace') && mode==='softedit' && softSel>=0){
    e.preventDefault(); removeSoftNode(softSel); return;
  }
  /* delete the selected region when nothing else is being edited */
  if(e.key==='Delete' && mode!=='softedit' && activeUID!==null && typeof deleteRegion==='function'){
    e.preventDefault(); deleteRegion(activeUID); return;
  }
  /* 1 / 2 / 3 flip the film between before, after and overlay */
  if(!e.ctrlKey && !e.metaKey && !e.altKey && ['1','2','3'].includes(e.key) && typeof setFilmState==='function'){
    e.preventDefault(); setFilmState({'1':'before','2':'after','3':'overlay'}[e.key]); return;
  }
});
document.addEventListener('keyup', e=>{
  if(e.key==='h'||e.key==='H'){ peek=false; applyLayers(); }
  if(e.key===' ' && spacePan){ setPanMode(false, true); }
});
let spacePan=false;
function setPanMode(on, fromSpace){
  panMode=!!on; spacePan = fromSpace ? !!on : spacePan;
  document.body.classList.toggle('pan-mode', panMode);
  const b=$('zdPan'); if(b) b.setAttribute('aria-pressed', panMode?'true':'false');
}

/* ==========================================================================
   V4 — LAYER VISIBILITY
   ========================================================================== */
function applyLayers(){
  markerLayer.classList.toggle('dim', !layers.points || peek);
  renderTracing();
  renderVTO();
  rescaleMarkers();
  const bar=$('layerBar');
  if(bar) bar.querySelectorAll('button[data-layer]').forEach(b=>b.setAttribute('aria-pressed', layers[b.dataset.layer]?'true':'false'));
}

/* loupe */
function moveLoupe(c){
  const z=2.5, R=55*k();
  loupeLayer.style.display='';
  $('loupeCircle').setAttribute('cx',c.x); $('loupeCircle').setAttribute('cy',c.y); $('loupeCircle').setAttribute('r',R);
  $('loupeRing').setAttribute('cx',c.x); $('loupeRing').setAttribute('cy',c.y); $('loupeRing').setAttribute('r',R);
  $('loupeRing').setAttribute('stroke-width',1.5*k());
  $('loupeCrossH').setAttribute('x1',c.x-R*0.35); $('loupeCrossH').setAttribute('x2',c.x+R*0.35);
  $('loupeCrossH').setAttribute('y1',c.y); $('loupeCrossH').setAttribute('y2',c.y);
  $('loupeCrossV').setAttribute('y1',c.y-R*0.35); $('loupeCrossV').setAttribute('y2',c.y+R*0.35);
  $('loupeCrossV').setAttribute('x1',c.x); $('loupeCrossV').setAttribute('x2',c.x);
  loupeImage.setAttribute('transform',`translate(${c.x*(1-z)} ${c.y*(1-z)}) scale(${z})`);
}
function hideLoupe(){ loupeLayer.style.display='none'; }

/* ==========================================================================
   SIDEBAR UI
   ========================================================================== */
function buildSelect(){
  const groups={};
  LM.forEach(l=>{ (groups[l.g]=groups[l.g]||[]).push(l); });
  Object.keys(groups).forEach(g=>{
    const og=document.createElement('optgroup'); og.label=GROUPNAMES[g];
    groups[g].forEach(l=>{
      const o=document.createElement('option'); o.value=l.k;
      o.textContent=`${l.a} — ${l.n}${l.opt?' (optional)':''}`;
      og.appendChild(o);
    });
    select.appendChild(og);
  });
  select.addEventListener('change',()=>setCurrent(LM.findIndex(l=>l.k===select.value)));
}
function updateStatus(){
  statusDiv.innerHTML='';
  let lastG=null;
  LM.forEach((l,i)=>{
    if(l.g!==lastG){
      lastG=l.g;
      const h=document.createElement('div'); h.className='grouphead'; h.textContent=GROUPNAMES[l.g];
      statusDiv.appendChild(h);
    }
    const row=document.createElement('div');
    row.className='lm-row '+(pts[l.k]?'placed':(l.opt?'optional':'missing'))+(i===current?' active':'');
    row.innerHTML=`<span class="abbr">${l.a}</span><span class="nm" title="${l.n}">${l.n}</span>
      <span class="st">${pts[l.k]?'✓':(l.opt?'opt':'—')}</span>`;
    row.addEventListener('click',()=>setCurrent(i));
    statusDiv.appendChild(row);
  });
  const req=LM.filter(l=>!l.opt), done=req.filter(l=>pts[l.k]).length;
  $('progressText').textContent=`${done} / ${req.length} required landmarks placed`;
  $('progressBar').style.width=(done/req.length*100)+'%';
  const chip=$('calibChip');
  chip.className='chip '+(scaleMM!==null?'ok':'warn');
  chip.textContent = scaleMM!==null ? `Calibrated · ${(1/scaleMM).toFixed(2)} px/mm` : 'Not calibrated';
}
function buildTraceUI(){
  const wrap=$('traceToggles'), legend=$('traceLegend');
  const groups={};
  TRACES.forEach(t=>{(groups[t.grp]=groups[t.grp]||[]).push(t);});
  Object.keys(groups).forEach(g=>{
    const h=document.createElement('div');
    h.style.cssText='grid-column:1/-1;font-size:.74rem;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#5d7286;margin-top:6px';
    h.textContent=g; wrap.appendChild(h);
    groups[g].forEach(t=>{
      const lab=document.createElement('label'); lab.className='toggle';
      lab.innerHTML=`<input type="checkbox" checked><span class="swatch" style="background:${t.color}"></span><span style="font-size:.79rem">${t.label}</span>`;
      lab.querySelector('input').addEventListener('change',e=>{traceOn[t.id]=e.target.checked; renderTracing();});
      lab.dataset.tid=t.id;
      wrap.appendChild(lab);
      const li=document.createElement('div'); li.className='toggle';
      li.innerHTML=`<span class="swatch" style="background:${t.color}"></span><span style="font-size:.78rem">${t.label}</span>`;
      legend.appendChild(li);
    });
  });
}

/* tabs */
document.querySelectorAll('.tabs button').forEach(b=>{
  b.addEventListener('click',()=>{
    document.querySelectorAll('.tabs button').forEach(x=>x.setAttribute('aria-selected', x===b));
    document.querySelectorAll('.tabpanel').forEach(p=>p.hidden = p.id!==b.dataset.panel);
    activePanel = b.dataset.panel;
    document.body.classList.add('sheet-open');
    renderTracing();
  });
});

/* ==========================================================================
   V6 — EXPLICIT INTERACTION MODEL
   Nothing is ever plotted by accident. The film starts in 'idle': clicks only
   pan, zoom and select. A tool must be armed before any point is created, and
   every drawing tool ends with an explicit Finish / Cancel.
   ========================================================================== */
let mode = 'idle';   // 'idle' | 'place' | 'soft' | 'softedit' | 'region'
let armedKey = null;
let pendingTap = null, lpTimer = null;
const LONGPRESS = 450;

const MODE_TEXT = {
  idle:     'Idle — click to pan, wheel to zoom. Nothing is plotted until a tool is armed.',
  place:    'Placing landmarks — click to place the selected landmark. Press Esc or Finish to stop.',
  soft:     'Tracing silhouette — click along the profile, then Finish.',
  softedit: 'Editing silhouette — drag nodes or handles · double-click the curve to add a node · Alt-drag breaks handle symmetry.',
  region:   'Drawing region polygon — click corners, then Close polygon.'
};
function setMode(m){
  mode = m;
  const chip = $('modeChip');
  chip.classList.toggle('draw', m!=='idle');
  syncModeChip(); syncNudgePad();
  const sd=$('softDraw');     if(sd) sd.textContent = m==='soft' ? 'Tracing…' : 'Trace manually';
  const se=$('softEdit');     if(se){ se.textContent = m==='softedit' ? 'Editing…' : 'Edit nodes';
                                      se.classList.toggle('success', m==='softedit'); }
  const rd=$('regionDraw');   if(rd) rd.textContent = m==='region' ? 'Drawing…' : 'Draw custom polygon';
  const pl=$('placeTool');    if(pl){ pl.textContent = m==='place' ? '● Placing landmarks' : 'Start placing landmarks';
                                      pl.className = 'btn '+(m==='place'?'success':'secondary'); }
  const db=$('drawBar'); if(db) db.classList.toggle('show', m!=='idle');
  const dc=$('drawClose'); if(dc) dc.textContent = m==='region' ? '✓ Close polygon'
                                : m==='place' ? '✓ Finish placing' : '✓ Finish';
  /* landmarks are inert unless the landmark tool is armed — they can no longer
     be nudged while working on the VTO */
  document.body.classList.toggle('lm-locked', m!=='place');
  if(m!=='place' && armedKey) disarm();
  updateSoftInfo();
}
function setEditMode(on){
  document.body.classList.toggle('edit-mode', !!on || !!armedKey);
}
document.addEventListener('keydown', e=>{ if(e.key==='Control'||e.key==='Meta') setEditMode(true); });
document.addEventListener('keyup',   e=>{ if(e.key==='Control'||e.key==='Meta') setEditMode(false); });
window.addEventListener('blur', ()=>setEditMode(false));

function nearestMarker(c, radius){
  let best=null, bd=radius;
  for(const key in pts){
    const d = dist(c, pts[key]);
    if(d<bd){ bd=d; best=key; }
  }
  return best;
}
function armMarker(key){
  armedKey = key;
  setEditMode(true);
  markerLayer.querySelectorAll('.lm-group').forEach(g=>g.classList.toggle('armed', g.dataset.lm===key));
  if(navigator.vibrate) try{ navigator.vibrate(18); }catch(_){}
}
function disarm(){
  armedKey=null;
  markerLayer.querySelectorAll('.lm-group').forEach(g=>g.classList.remove('armed'));
  setEditMode(false);
}
function startDrag(key,c){
  dragKey=key;
  dragOff={x:c.x-pts[key].x, y:c.y-pts[key].y};
  setCurrent(LM.findIndex(l=>l.k===key));
}
function doPlace(c){
  place(LM[current].k, c.x, c.y);
  if($('autoAdvance').checked) setCurrent(nextUnplaced(current+1)); else highlightSelected();
}

svg.addEventListener('pointerdown', evt=>{
  const c = toSvg(evt);
  /* pan always wins: shift, middle button, space-hold or the ✋ toolbar toggle */
  if(evt.button===1 || evt.shiftKey || panMode){ panStart(evt,c); return; }
  if(mode==='soft'){ softAdd(c); return; }
  if(mode==='region'){ regionAdd(c); return; }

  const hitR = 13*k();

  /* silhouette node / bezier handle editing */
  if(mode==='softedit'){
    const h = nearestSoftHandle(c, hitR);
    if(h){ pushHistory(); dragHandle={idx:h.idx, side:h.side}; svg.setPointerCapture(evt.pointerId); return; }
    const ni = nearestSoftNode(c, hitR);
    if(ni>=0){
      pushHistory(); softSel=ni; dragSoft={idx:ni, ox:c.x-softPts[ni].x, oy:c.y-softPts[ni].y};
      svg.setPointerCapture(evt.pointerId); renderVTO(); return;
    }
    panStart(evt,c); return;
  }


  /* region shape editing takes precedence over landmark placement */
  if(editUID!==null){
    const v = nearestVertex(c, hitR);
    if(v){
      pushHistory();
      dragVertex = v; svg.setPointerCapture(evt.pointerId); return;
    }
    if(evt.altKey && insertVertex(c)){ return; }
    const r = regions.find(x=>x.uid===editUID);
    if(r && !r.locked && pointInPoly(c, r.poly) && (evt.ctrlKey||evt.metaKey||evt.pointerType==='touch')){
      pushHistory();
      dragRegion = {uid:r.uid, x:c.x, y:c.y, dx0:r.dx, dy0:r.dy, px0:r.poly.map(q=>({x:q.x,y:q.y}))};
      svg.setPointerCapture(evt.pointerId); return;
    }
  }

  /* landmarks only respond while the landmark tool is armed */
  const near = mode==='place' ? nearestMarker(c, hitR) : null;

  if((evt.ctrlKey||evt.metaKey) && near){
    startDrag(near,c); svg.setPointerCapture(evt.pointerId); return;
  }
  if(armedKey && near===armedKey){
    startDrag(armedKey,c); svg.setPointerCapture(evt.pointerId); return;
  }

  if(evt.pointerType==='touch'){
    pendingTap = {x:c.x, y:c.y, moved:false, px:evt.clientX, py:evt.clientY};
    svg.setPointerCapture(evt.pointerId);
    if(near){
      clearTimeout(lpTimer);
      lpTimer = setTimeout(()=>{
        lpTimer=null; pendingTap=null;
        armMarker(near); startDrag(near,c);
      }, LONGPRESS);
    }
    return;
  }
  if(armedKey) disarm();
  /* idle: a click never creates a point — it pans */
  if(mode!=='place'){ panStart(evt,c); return; }
  doPlace(c);
});

svg.addEventListener('pointermove', evt=>{
  const c=toSvg(evt);
  if(loupeOn) moveLoupe(c);
  /* highlight the start dot whenever the pointer is inside the closing radius */
  if(mode==='region' && regionDraft && regionDraft.length>=3){
    const hot = dist(c, regionDraft[0]) < 9*k();
    if(hot!==drawSnapHot){ drawSnapHot=hot; renderVTO(); }
  } else if(drawSnapHot){ drawSnapHot=false; renderVTO(); }
  if(dragHandle){ moveSoftHandle(c, evt.altKey); return; }
  if(dragSoft){
    const n=softPts[dragSoft.idx];
    n.x=c.x-dragSoft.ox; n.y=c.y-dragSoft.oy;
    renderVTO(); return;
  }
  if(dragVertex){
    const r=regions.find(x=>x.uid===dragVertex.uid);
    if(r && !r.locked){ r.poly[dragVertex.idx]={x:c.x,y:c.y}; refreshCentroid(r); renderVTO(); }
    return;
  }
  if(dragRegion){
    const r=regions.find(x=>x.uid===dragRegion.uid);
    if(r){
      const ddx=c.x-dragRegion.x, ddy=c.y-dragRegion.y;
      if(scaleMM!==null){
        r.dx = +(dragRegion.dx0 + ddx*scaleMM*facing()).toFixed(2);
        r.dy = +(dragRegion.dy0 + ddy*scaleMM).toFixed(2);
        syncRegionInputs(r);
      } else {
        r.poly = dragRegion.px0.map(q=>({x:q.x+ddx, y:q.y+ddy}));
        refreshCentroid(r);
      }
      renderVTO();
    }
    return;
  }
  revealNearest(c);
  if(dragKey){
    pts[dragKey]={x:c.x-dragOff.x, y:c.y-dragOff.y};
    rescaleMarkers(); renderTracing(); renderVTO(); return;
  }
  if(pendingTap){
    if(Math.hypot(evt.clientX-pendingTap.px, evt.clientY-pendingTap.py) > 6){
      clearTimeout(lpTimer); lpTimer=null;
      pendingTap.moved=true;
      viewBox.x -= (c.x-pendingTap.x); viewBox.y -= (c.y-pendingTap.y);
      updateViewBox();
    }
    return;
  }
  if(panning){
    viewBox.x -= (c.x-panning.x); viewBox.y -= (c.y-panning.y);
    updateViewBox(); return;
  }
});
svg.addEventListener('pointerup', evt=>{
  clearTimeout(lpTimer); lpTimer=null;
  if(dragHandle){ dragHandle=null; pendingTap=null; panning=null; updateSoftInfo(); scheduleVTO(); return; }
  if(dragSoft){ dragSoft=null; pendingTap=null; panning=null; updateSoftInfo(); scheduleVTO(); return; }
  if(dragVertex){ dragVertex=null; pendingTap=null; panning=null; buildRegionList(); scheduleVTO(); return; }
  if(dragRegion){ dragRegion=null; pendingTap=null; panning=null; buildRegionList(); scheduleVTO(); return; }
  if(dragKey){ dragKey=null; updateStatus(); renderVTO(); scheduleVTO(); pendingTap=null; panning=null; return; }
  if(pendingTap && !pendingTap.moved){
    if(armedKey) disarm();
    else if(mode==='place') doPlace({x:pendingTap.x, y:pendingTap.y});
  }
  pendingTap=null; panning=null;
});
svg.addEventListener('pointercancel', ()=>{ clearTimeout(lpTimer); lpTimer=null; dragKey=null; panning=null; pendingTap=null; dragVertex=null; dragRegion=null; dragSoft=null; dragHandle=null; });

/* reveal the nearest landmark when the point layer is dimmed */
let revealed=null;
function revealNearest(c){
  if(layers.points && !peek){ if(revealed){ revealed=null; markerLayer.querySelectorAll('.reveal').forEach(g=>g.classList.remove('reveal')); } return; }
  const near = nearestMarker(c, 16*k());
  if(near===revealed) return;
  revealed=near;
  markerLayer.querySelectorAll('.lm-group').forEach(g=>g.classList.toggle('reveal', g.dataset.lm===near));
}
svg.addEventListener('pointerleave', ()=>{ hideLoupe(); hideTip(); });
svg.addEventListener('wheel', evt=>{
  evt.preventDefault();
  const c=toSvg(evt);
  zoomAt(evt.deltaY>0?1.12:0.89, c.x, c.y);
}, {passive:false});
svg.addEventListener('dblclick', evt=>{
  const c=toSvg(evt);
  if(mode==='region'){ regionFinish(); return; }
  if(mode==='soft'){ softFinish(); return; }
  if(mode==='softedit'){
    /* double-click a node removes it, double-click the curve inserts one */
    const ni = nearestSoftNode(c, 9*k());
    if(ni>=0){ removeSoftNode(ni); return; }
    if(insertSoftNode(c)) return;
    return;
  }
  zoomAt(0.65, c.x, c.y);
});

/* ==========================================================================
   TRACING VISIBILITY GATE
   ========================================================================== */
let tracingMode='auto', donePlotting=false, activePanel='panel-lm';
function requiredPlaced(){
  return LM.filter(l=>!l.opt && l.g!=='calib').every(l=>pts[l.k]);
}
function tracingVisible(){
  if(tracingMode==='off') return false;
  if(tracingMode==='always') return true;
  return donePlotting || requiredPlaced() || activePanel!=='panel-lm';
}
function refreshDoneBtn(){
  const b=$('donePlot');
  b.textContent = donePlotting ? 'Resume plotting' : 'Done plotting';
  b.className = 'btn '+(donePlotting?'secondary':'success');
}

/* ==========================================================================
   VTO — SOFT-TISSUE SILHOUETTE  (named nodes + cubic bezier handles)
   A node is {x,y,h1,h2,name,corner}. h1/h2 are handle OFFSETS relative to the
   node (incoming / outgoing). null means "auto" — a Catmull-Rom handle derived
   from the neighbours, so the curve is C1-continuous and never wavy.
   ========================================================================== */
let softPts = [];              // the node chain
let softSel = -1;              // selected node index
let dragSoft = null;           // {idx} while dragging a node
let dragHandle = null;         // {idx, side, mirror} while dragging a handle

function mkNode(x,y,name,corner){ return {x, y, h1:null, h2:null, name:name||'', corner:!!corner}; }
/* ---- curve construction -------------------------------------------------
   v7 built each Bézier handle as (p2 - p0)/6. On a convex peak (nose tip,
   chin, lip vermilion) the p0→p2 chord is short and points across the peak,
   so the handles were far too short and the drawn curve cut *inside* the
   plotted nodes — exactly the "outline sits inside my dots" report.

   v8 uses a centripetal Catmull-Rom → Bézier conversion: the handle direction
   is the unit tangent at the node and its length scales with the adjacent
   chord, so the curve passes through every node and follows the convexity
   instead of shortcutting it. Handle length is clamped to 40% of the chord so
   the curve can never loop back on itself.                                  */
function softSmoothing(){ const e=$('softSmooth'); return e ? Math.max(0,Math.min(1,(+e.value)/100)) : 0.55; }
function curveTension(){ return 0.22 + softSmoothing()*0.26; }   /* 0.22 – 0.48 */
function unitTangent(N,i){
  const p0=N[i-1]||N[i], p2=N[i+1]||N[i];
  let vx=p2.x-p0.x, vy=p2.y-p0.y;
  const L=Math.hypot(vx,vy);
  if(L<1e-6) return {x:0,y:0};
  return {x:vx/L, y:vy/L};
}
function ctrlOut(N,i){
  const n=N[i];
  if(n.h2) return {x:n.x+n.h2.dx, y:n.y+n.h2.dy};
  const p2=N[i+1]||n;
  const chord=Math.hypot(p2.x-n.x,p2.y-n.y);
  if(n.corner || chord<1e-6) return {x:n.x+(p2.x-n.x)/3, y:n.y+(p2.y-n.y)/3};
  const t=unitTangent(N,i), len=Math.min(chord*curveTension(), chord*0.4);
  return {x:n.x+t.x*len, y:n.y+t.y*len};
}
function ctrlIn(N,i){
  const n=N[i];
  if(n.h1) return {x:n.x+n.h1.dx, y:n.y+n.h1.dy};
  const p0=N[i-1]||n;
  const chord=Math.hypot(n.x-p0.x,n.y-p0.y);
  if(n.corner || chord<1e-6) return {x:n.x+(p0.x-n.x)/3, y:n.y+(p0.y-n.y)/3};
  const t=unitTangent(N,i), len=Math.min(chord*curveTension(), chord*0.4);
  return {x:n.x-t.x*len, y:n.y-t.y*len};
}
/** node chain → smooth cubic path that interpolates every node exactly */
function nodePath(N){
  if(!N || N.length<2) return '';
  let d=`M ${N[0].x} ${N[0].y}`;
  for(let i=0;i<N.length-1;i++){
    const c1=ctrlOut(N,i), c2=ctrlIn(N,i+1);
    d+=` C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${N[i+1].x} ${N[i+1].y}`;
  }
  return d;
}
const splinePath = nodePath;   /* back-compat alias */

function bez(p0,p1,p2,p3,t){
  const u=1-t, a=u*u*u, b=3*u*u*t, c=3*u*t*t, d=t*t*t;
  return {x:a*p0.x+b*p1.x+c*p2.x+d*p3.x, y:a*p0.y+b*p1.y+c*p2.y+d*p3.y};
}
/** nearest point on the silhouette: {seg, t, p, d} */
function nearestOnSoft(c){
  let best=null;
  for(let i=0;i<softPts.length-1;i++){
    const p0=softPts[i], p3=softPts[i+1], p1=ctrlOut(softPts,i), p2=ctrlIn(softPts,i+1);
    for(let s=0;s<=24;s++){
      const t=s/24, p=bez(p0,p1,p2,p3,t), d=dist(c,p);
      if(!best || d<best.d) best={seg:i, t, p, d};
    }
  }
  return best;
}
/** de Casteljau split — inserts a node without changing the drawn shape */
function insertSoftNode(c){
  const hit = nearestOnSoft(c);
  if(!hit || hit.d > 9*k()) return false;
  pushHistory();
  const i=hit.seg, t=hit.t;
  const p0=softPts[i], p3=softPts[i+1];
  const p1=ctrlOut(softPts,i), p2=ctrlIn(softPts,i+1);
  const lerp=(a,b)=>({x:a.x+(b.x-a.x)*t, y:a.y+(b.y-a.y)*t});
  const a=lerp(p0,p1), b=lerp(p1,p2), cc=lerp(p2,p3);
  const d=lerp(a,b), e=lerp(b,cc), m=lerp(d,e);
  p0.h2={dx:a.x-p0.x, dy:a.y-p0.y};
  p3.h1={dx:cc.x-p3.x, dy:cc.y-p3.y};
  const node=mkNode(m.x, m.y, 'custom');
  node.h1={dx:d.x-m.x, dy:d.y-m.y};
  node.h2={dx:e.x-m.x, dy:e.y-m.y};
  softPts.splice(i+1,0,node);
  softSel=i+1;
  updateSoftInfo(); renderVTO(); scheduleVTO();
  return true;
}
function removeSoftNode(i){
  if(i<0||i>=softPts.length||softPts.length<=2) return;
  pushHistory(); softPts.splice(i,1); softSel=-1; updateSoftInfo(); renderVTO(); scheduleVTO();
}
function nearestSoftNode(c, radius){
  let bi=-1, bd=radius;
  softPts.forEach((n,i)=>{ const d=dist(c,n); if(d<bd){bd=d; bi=i;} });
  return bi;
}
function softNodeDist(c){
  let bd=Infinity; softPts.forEach(n=>{ const d=dist(c,n); if(d<bd) bd=d; });
  return bd;
}
/** the node itself always wins a tie, so a node is never hard to grab */
function nearestSoftHandle(c, radius){
  if(mode!=='softedit') return null;
  let best=null, bd=radius;
  softPts.forEach((n,i)=>{
    if(i>0){ const a=ctrlIn(softPts,i); const d=dist(c,a); if(d<bd){bd=d; best={idx:i, side:1, d};} }
    if(i<softPts.length-1){ const b=ctrlOut(softPts,i); const d=dist(c,b); if(d<bd){bd=d; best={idx:i, side:2, d};} }
  });
  if(best && softNodeDist(c) <= best.d) return null;
  return best;
}
/** drag a handle; the opposite handle mirrors unless the node is a corner or Alt is held */
function moveSoftHandle(c, alt){
  const n=softPts[dragHandle.idx];
  const off={dx:c.x-n.x, dy:c.y-n.y};
  if(dragHandle.side===1){
    n.h1=off;
    if(!n.corner && !alt) n.h2={dx:-off.dx, dy:-off.dy};
  } else {
    n.h2=off;
    if(!n.corner && !alt) n.h1={dx:-off.dx, dy:-off.dy};
  }
  renderVTO();
}

/* v7's "Auto silhouette" placed thirteen nodes by extrapolating fixed
   fractions from a handful of landmarks. On real films those nodes sat off
   the actual profile and every user redrew them, so the feature is gone: the
   silhouette is traced by the clinician, which is also the only defensible
   input for a prediction. */

function softAdd(c){
  pushHistory();
  softPts.push(mkNode(c.x,c.y));
  renderVTO(); updateSoftInfo();
}
function softFinish(){ setMode('idle'); softSel=-1; updateSoftInfo(); renderVTO(); }
function updateSoftInfo(){
  const el2=$('softInfo'); if(!el2) return;
  const kink = softPts.length>2 ? outlineKink(simulateOutlineSafe()) : 0;
  const bound = softPts.length>1 ? RATIOS.filter(rt=>pts[rt.k]).length : 0;
  el2.innerHTML = softPts.length
    ? `<strong>${softPts.length}</strong> nodes · ${bound} soft-tissue landmark${bound===1?'':'s'} bound as zone anchors · `
      + (mode==='softedit'?'handles live — drag a node or its handle, double-click the curve to add a node':'Edit nodes to reshape')
      + (kink>62 ? ` · <span style="color:var(--danger)">profile discontinuity (${kink.toFixed(0)}°) — widen the transition band</span>` : '')
    : 'No silhouette yet — press <strong>Trace profile</strong> and click along the soft-tissue outline from forehead to throat.';
}
function simulateOutlineSafe(){ try{ return simulate().outline; }catch(_){ return softPts; } }

/* ==========================================================================
   VTO — REGIONS
   ========================================================================== */
const REGION_TYPES = [
  {id:'maxilla',  name:'Maxilla (Le Fort I)',   rep:'A'},
  {id:'mandible', name:'Mandible (BSSO)',       rep:'B'},
  {id:'chin',     name:'Chin (genioplasty)',    rep:'Pog'},
  {id:'u1',       name:'Upper incisor',         rep:'U1i'},
  {id:'l1',       name:'Lower incisor',         rep:'L1i'},
  {id:'u6',       name:'Upper molar',           rep:null},
  {id:'l6',       name:'Lower molar',           rep:null},
  {id:'custom',   name:'Custom region',         rep:null}
];
const RT = {}; REGION_TYPES.forEach(r=>RT[r.id]=r);
let regions = [];       // {uid,role,type,name,poly,dx,dy,rot,cx,cy,locked,smooth}
let regionDraft = null;
let drawSnapHot = false;   // pointer is inside the closing radius of the start node
let regionRole = 'custom';   // role assigned to the next drawn region
let regionUID = 1;

function polyCentroid(poly){
  let a=0,cx=0,cy=0;
  for(let i=0;i<poly.length;i++){
    const p=poly[i], q=poly[(i+1)%poly.length];
    const f=p.x*q.y-q.x*p.y; a+=f; cx+=(p.x+q.x)*f; cy+=(p.y+q.y)*f;
  }
  if(Math.abs(a)<1e-9){
    return {x:poly.reduce((s,p)=>s+p.x,0)/poly.length, y:poly.reduce((s,p)=>s+p.y,0)/poly.length};
  }
  a*=0.5; return {x:cx/(6*a), y:cy/(6*a)};
}
function pointInPoly(p, poly){
  let inside=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const xi=poly[i].x, yi=poly[i].y, xj=poly[j].x, yj=poly[j].y;
    if(((yi>p.y)!==(yj>p.y)) && (p.x < (xj-xi)*(p.y-yi)/((yj-yi)||1e-9)+xi)) inside=!inside;
  }
  return inside;
}
/* v7's landmark-derived preset polygons and the auto silhouette have been
   removed: they produced anatomically wrong cut lines (a "maxilla" that
   swallowed the alveolus, a "chin" that reached above B point), and users had
   to redraw them anyway. Regions are now always drawn by the clinician and
   given a role, which is what decides the soft-tissue driver. */

/** closed Catmull-Rom → cubic bezier. t = 0 gives the raw polygon. */
function closedPath(poly, t){
  if(!poly || poly.length<2) return '';
  const n=poly.length;
  if(n===2) return `M ${poly[0].x} ${poly[0].y} L ${poly[1].x} ${poly[1].y} Z`;
  const tension = Math.max(0, Math.min(1, t===undefined?0.65:t));
  if(tension<0.02) return 'M '+poly.map(p=>`${p.x} ${p.y}`).join(' L ')+' Z';
  const at=i=>poly[(i%n+n)%n];
  let d=`M ${poly[0].x} ${poly[0].y}`;
  for(let i=0;i<n;i++){
    const p0=at(i-1), p1=at(i), p2=at(i+1), p3=at(i+2);
    const c1={x:p1.x+(p2.x-p0.x)/6*tension, y:p1.y+(p2.y-p0.y)/6*tension};
    const c2={x:p2.x-(p3.x-p1.x)/6*tension, y:p2.y-(p3.y-p1.y)/6*tension};
    d+=` C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${p2.x} ${p2.y}`;
  }
  return d+' Z';
}
function regionD(r){ return closedPath(r.poly, r.smooth); }
function defaultSmooth(){ const el2=$('smoothDefault'); return el2 ? (+el2.value)/100 : 0.65; }

function addRegion(role, poly, smooth){
  pushHistory();
  const c=polyCentroid(poly);
  const rt = RT[role] || RT.custom;
  regions.push({uid:regionUID++, role:rt.id, type:rt.id, name:rt.name, poly,
    dx:0, dy:0, rot:0, cx:c.x, cy:c.y, locked:false,
    smooth: smooth===undefined ? defaultSmooth() : smooth});
  /* the closed region is selected but NOT put into shape editing: vertex dots
     disappear the moment the polygon closes, which is the whole point of the
     explicit close. Press "Edit shape" on its card to bring the handles back. */
  editUID = null;
  activeUID = regions[regions.length-1].uid;
  buildRegionList(); renderVTO(); scheduleVTO();
}
function regionAdd(c){
  if(!regionDraft) regionDraft=[];
  /* clicking the first point again closes the polygon */
  if(regionDraft.length>=3 && dist(c, regionDraft[0]) < 9*k()){ regionFinish(); return; }
  regionDraft.push({x:c.x,y:c.y});
  renderVTO();
}
function regionFinish(){
  if(regionDraft && regionDraft.length>=3){
    addRegion(regionRole || ($('regionRole') ? $('regionRole').value : 'custom'), regionDraft);
    $('regionInfo').textContent='Region closed — nodes hidden. Set its role and movement below, or press “Edit shape” to adjust the outline.';
  } else if(regionDraft && regionDraft.length){
    $('regionInfo').textContent='A region needs at least three points — nothing was added.';
  }
  regionDraft=null; drawSnapHot=false; setMode('idle'); renderVTO();
}
/** recompute the centroid after a vertex edit, keeping any custom rotation centre */
function refreshCentroid(r){
  if(r.pivot) return;
  const c=polyCentroid(r.poly); r.cx=c.x; r.cy=c.y;
}
function regionAt(c){
  for(let i=regions.length-1;i>=0;i--) if(pointInPoly(c, regions[i].poly)) return regions[i];
  return null;
}
function nearestVertex(c, radius){
  const r = regions.find(x=>x.uid===editUID); if(!r) return null;
  let best=null, bd=radius;
  r.poly.forEach((p,i)=>{ const d=dist(c,p); if(d<bd){ bd=d; best={uid:r.uid, idx:i}; } });
  return best;
}
/** insert a vertex on the nearest edge of the region being edited */
function insertVertex(c){
  const r = regions.find(x=>x.uid===editUID); if(!r) return false;
  let bi=-1, bd=6*k(), bp=null;
  for(let i=0;i<r.poly.length;i++){
    const a=r.poly[i], b=r.poly[(i+1)%r.poly.length];
    const ab=sub(b,a), L2=ab.x*ab.x+ab.y*ab.y||1e-9;
    let t=((c.x-a.x)*ab.x+(c.y-a.y)*ab.y)/L2; t=Math.max(0,Math.min(1,t));
    const q={x:a.x+ab.x*t, y:a.y+ab.y*t};
    const d=dist(c,q);
    if(d<bd){ bd=d; bi=i; bp=q; }
  }
  if(bi<0) return false;
  pushHistory();
  r.poly.splice(bi+1,0,bp); refreshCentroid(r); renderVTO(); scheduleVTO();
  return true;
}
function regionTransform(r){
  const th=r.rot*Math.PI/180, cos=Math.cos(th), sin=Math.sin(th);
  const tx=(scaleMM? r.dx/scaleMM : 0)*facing();
  const ty=(scaleMM? r.dy/scaleMM : 0);
  return p=>{
    const x=p.x-r.cx, y=p.y-r.cy;
    return {x:r.cx + x*cos - y*sin + tx, y:r.cy + x*sin + y*cos + ty};
  };
}
function regionTransformAttr(r){
  const tx=(scaleMM? r.dx/scaleMM : 0)*facing();
  const ty=(scaleMM? r.dy/scaleMM : 0);
  return `translate(${tx} ${ty}) rotate(${r.rot} ${r.cx} ${r.cy})`;
}
let activeUID = null;
function activeRegion(){ return regions.find(r=>r.uid===activeUID) || null; }

function deleteRegion(uid){
  const i=regions.findIndex(r=>r.uid===uid);
  if(i<0) return false;
  pushHistory();
  regions.splice(i,1);
  if(editUID===uid) editUID=null;
  if(activeUID===uid) activeUID = regions.length ? regions[Math.max(0,i-1)].uid : null;
  buildRegionList(); renderVTO(); renderReadout(); scheduleVTO();
  return true;
}
function buildRegionList(){
  const box=$('regionList'); box.innerHTML='';
  if(!regions.length){
    box.innerHTML='<div class="mini-note">No regions yet. Pick a role, press <strong>Draw region</strong> and outline the bone or tooth segment on the film.</div>';
    renderReadout();
    return;
  }
  if(!regions.some(r=>r.uid===activeUID)) activeUID = regions[regions.length-1].uid;
  const r = activeRegion();

  /* --- tab strip: one tab per region, horizontally scrollable on small screens --- */
  const tabs=document.createElement('div'); tabs.className='rgtabs'; tabs.setAttribute('role','tablist');
  regions.forEach(x=>{
    const b=document.createElement('button');
    b.type='button'; b.setAttribute('role','tab');
    b.setAttribute('aria-selected', String(x.uid===activeUID));
    b.innerHTML = escapeHTML(x.name.replace(/\s*\(.*\)/,'')) + (regionMoved(x)?'<span class="dot"></span>':'');
    b.addEventListener('click',()=>{ activeUID=x.uid; if(editUID!==null) editUID=x.uid; buildRegionList(); renderVTO(); });
    tabs.appendChild(b);
  });
  box.appendChild(tabs);

  /* --- one shared control block for whichever region is selected --- */
  const d=document.createElement('div'); d.className='rgctl'; d.dataset.uid=r.uid;
  const sm=Math.round((r.smooth===undefined?0.65:r.smooth)*100);
  d.innerHTML=`<div class="rghead">
      <span class="rgname">${escapeHTML(r.name)}</span>
      <span style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
        <label class="mini-note" style="margin:0">Role
          <select data-role>${REGION_TYPES.map(t=>`<option value="${t.id}"${t.id===(r.role||r.type)?' selected':''}>${t.name}</option>`).join('')}</select>
        </label>
        <button class="xbtn" data-edit aria-pressed="${r.uid===editUID}">${r.uid===editUID?'Editing ✓':'Edit shape'}</button>
        <label class="toggle" style="font-size:.74rem"><input type="checkbox" data-lock ${r.locked?'checked':''}><span>Lock</span></label>
        <button class="xbtn danger" data-del>Remove</button>
      </span></div>
    <div class="rrow"><span>A→P</span><input type="range" data-k="dx" min="-15" max="15" step="0.5" value="${r.dx}"><input type="number" data-n="dx" step="0.1" value="${r.dx}"></div>
    <div class="rrow"><span>Vertical</span><input type="range" data-k="dy" min="-12" max="12" step="0.5" value="${r.dy}"><input type="number" data-n="dy" step="0.1" value="${r.dy}"></div>
    <div class="rrow"><span>Rotation</span><input type="range" data-k="rot" min="-15" max="15" step="0.5" value="${r.rot}"><input type="number" data-n="rot" step="0.1" value="${r.rot}"></div>
    <div class="rrow"><span>Smoothing</span><input type="range" data-s min="0" max="100" step="5" value="${sm}"><span style="font-size:.72rem;color:var(--muted)" data-sv>${sm}%</span></div>
    <div class="button-row" style="margin-top:8px">
      <button class="xbtn" data-reset>Reset this region</button>
      <button class="xbtn" data-fit>Centre view on region</button>
    </div>
    <div class="mini-note" style="margin-top:6px">A→P +forward (advancement) / −back (setback); vertical +down / −up (impaction), in millimetres; rotation degrees clockwise about ${r.pivot?'the prescribed centre':'the region centroid'}. With <em>Edit shape</em> on: drag a vertex, <span class="kbd">Alt-click</span> an edge to add one, double-click a vertex to remove it, <span class="kbd">Ctrl-drag</span> inside to slide the segment.</div>`;

  d.querySelectorAll('[data-k]').forEach(inp=>{
    inp.addEventListener('input',()=>{
      if(r.locked){ inp.value=r[inp.dataset.k]; return; }
      r[inp.dataset.k]=parseFloat(inp.value)||0;
      d.querySelector(`[data-n="${inp.dataset.k}"]`).value=r[inp.dataset.k];
      renderVTO(); renderReadout(); scheduleVTO();
    });
    inp.addEventListener('pointerdown',()=>{ if(!r.locked) pushHistory(); });
  });
  d.querySelectorAll('[data-n]').forEach(inp=>{
    inp.addEventListener('change',()=>{
      if(r.locked){ inp.value=r[inp.dataset.n]; return; }
      pushHistory();
      r[inp.dataset.n]=parseFloat(inp.value)||0;
      d.querySelector(`[data-k="${inp.dataset.n}"]`).value=r[inp.dataset.n];
      renderVTO(); renderReadout(); scheduleVTO();
    });
  });
  const sl=d.querySelector('[data-s]');
  sl.addEventListener('input',()=>{ r.smooth=(+sl.value)/100; d.querySelector('[data-sv]').textContent=sl.value+'%'; renderVTO(); });
  d.querySelector('[data-edit]').addEventListener('click',()=>{
    editUID = (editUID===r.uid) ? null : r.uid;
    buildRegionList(); renderVTO();
  });
  d.querySelector('[data-lock]').addEventListener('change',e=>{ r.locked=e.target.checked; });
  /* v7 rendered this button but never bound it, so regions could not be deleted */
  d.querySelector('[data-del]').addEventListener('click',()=>{
    if(!confirm(`Remove “${r.name}”? Its prescribed movement will be discarded.`)) return;
    deleteRegion(r.uid);
  });
  d.querySelector('[data-role]').addEventListener('change',e=>{
    pushHistory();
    const rt = RT[e.target.value] || RT.custom;
    r.role=rt.id; r.type=rt.id; r.name=rt.name;
    buildRegionList(); renderVTO(); renderReadout(); scheduleVTO();
  });
  d.querySelector('[data-reset]').addEventListener('click',()=>{
    pushHistory(); r.dx=0; r.dy=0; r.rot=0; buildRegionList(); renderVTO(); renderReadout(); scheduleVTO();
  });
  d.querySelector('[data-fit]').addEventListener('click',()=>{
    const w=base.w/2.2, h=base.h/2.2;
    viewBox={x:Math.max(0,r.cx-w/2), y:Math.max(0,r.cy-h/2), width:w, height:h};
    updateViewBox();
  });
  box.appendChild(d);
  renderReadout();
}

/** keeps the tab strip and shared control in step after a drag on the film */
function refreshRegionUI(){ buildRegionList(); }

/** all VTO numbers live here, off the radiograph */
function renderReadout(){
  const host=$('vtoReadout'); if(!host) return;
  const strip=$('deltaStrip');
  const moved = regions.filter(regionMoved);
  if(strip){
    strip.innerHTML = moved.map(r=>`<span>${escapeHTML(r.name.replace(/\s*\(.*\)/,''))} Δ ${escapeHTML(movementSummary(r))}</span>`).join('');
  }
  if(!regions.length && !softPts.length){
    host.innerHTML='<span class="sub" style="font-size:.76rem;color:var(--muted)">No regions or soft-tissue outline yet — the VTO readout will appear here.</span>';
    return;
  }
  let html = '<table><thead><tr><th>Region</th><th>A→P</th><th>Vertical</th><th>Rotation</th></tr></thead><tbody>'+
    regions.map(r=>`<tr><td>${escapeHTML(r.name)}</td>
      <td>${r.dx>0?'+':''}${r.dx.toFixed(1)} mm</td>
      <td>${r.dy>0?'+':''}${r.dy.toFixed(1)} mm</td>
      <td>${r.rot>0?'+':''}${r.rot.toFixed(1)}°</td></tr>`).join('')+'</tbody></table>';

  if(vtoResults){
    const keys=['SNA','SNB','ANB','Wits','Convexity','U1NAang','U1NAmm','L1NBang','L1NBmm','Overjet','Overbite','SoftConvexity','Nasolabial'];
    const rows=keys.map(kk=>{
      const row=rowFor(kk); if(!row) return '';
      const b=vtoResults.before[kk], a=vtoResults.after[kk];
      if(b===null||b===undefined||Number.isNaN(b)) return '';
      const dv=a-b;
      const cls = Math.abs(dv)<0.05?'':(dv>0?'up':'dn');
      const flag = band(a,row);
      return `<tr><td>${escapeHTML(row.name||kk)}</td><td>${b.toFixed(1)}${row.unit==='mm'?' mm':'°'}</td><td>${a.toFixed(1)}${row.unit==='mm'?' mm':'°'}</td>
        <td class="${cls}">${dv>0?'+':''}${dv.toFixed(1)}</td>
        <td>${flag==='within'?'<span class="v-norm">within</span>':flag==='above'?'<span class="v-high">above</span>':flag==='below'?'<span class="v-low">below</span>':'—'}</td></tr>`;
    }).filter(Boolean).join('');
    if(rows) html += '<table style="margin-top:8px"><thead><tr><th>Measurement</th><th>Pre</th><th>Post</th><th>Δ</th><th>Post vs norm</th></tr></thead><tbody>'+rows+'</tbody></table>';
  } else {
    html += '<div class="mini-note" style="margin-top:6px">Press <strong>Compute VTO</strong> for the pre → post measurement comparison.</div>';
  }
  host.innerHTML = html;
}

/* double-click a vertex removes it while editing */
svg.addEventListener('dblclick', evt=>{
  if(editUID===null) return;
  const c=toSvg(evt);
  const v=nearestVertex(c, 8*k());
  if(!v) return;
  const r=regions.find(x=>x.uid===v.uid);
  if(!r || r.locked || r.poly.length<=3) return;
  evt.stopPropagation();
  pushHistory();
  r.poly.splice(v.idx,1); refreshCentroid(r); renderVTO(); scheduleVTO();
}, true);

/* ==========================================================================
   VTO — SOFT-TISSUE RESPONSE RATIOS
   ========================================================================== */
const DEFAULT_RATIOS = [
  {k:'Pn',   drv:'maxilla',  h:0.20, hAdv:0.20, v:0.20, src:'Nasal tip : A-point 0.20 : 1 (maxillary advancement / impaction)'},
  {k:'Cm',   drv:'maxilla',  h:0.25, hAdv:0.25, v:0.20,
             extra:[{drv:'u1', h:0.10, hAdv:0.10, v:0.05}],
             src:'Columella : A-point 0.25 : 1, with a small (0.10 : 1) response to incisor movement — the source of nasolabial angle change'},
  {k:'Sn',   drv:'maxilla',  h:0.25, hAdv:0.25, v:0.20,
             extra:[{drv:'u1', h:0.22, hAdv:0.22, v:0.10}],
             src:'Subnasale : A-point 0.20-0.30 : 1, plus 0.20-0.25 : 1 to upper incisor advancement / retraction'},
  {k:"A'",   drv:'u1',       h:0.60, hAdv:0.45, v:0.25,
             extra:[{drv:'maxilla', h:0.30, hAdv:0.30, v:0.15}],
             src:"Labial superior sulcus : U1 0.55-0.65 : 1 on retraction, 0.40-0.50 : 1 on advancement — the lip base tracks the incisor but never more than the vermilion"},
  {k:'UL',   drv:'u1',       h:0.70, hAdv:0.45, v:0.20,
             src:'Labrale superius : U1 0.60-0.75 : 1 on retraction, 0.40-0.50 : 1 on advancement'},
  {k:'Sto',  drv:'u1',       h:0.60, hAdv:0.42, v:0.35,
             extra:[{drv:'l1', h:0.20, hAdv:0.20, v:0.15}],
             src:'Stomion : predominantly upper-incisor driven, with a minor lower-incisor contribution'},
  {k:'LL',   drv:'l1',       h:0.70, hAdv:0.60, v:0.30,
             extra:[{drv:'chin', h:0.25, hAdv:0.25, v:0.30},{drv:'u1', h:0.15, hAdv:0.15, v:0.05}],
             src:'Labrale inferius : L1 / B-point 0.60-0.80 : 1, with the lower lip additionally carried by chin advancement and draped by the upper incisor'},
  {k:'Si',   drv:'mandible', h:0.70, hAdv:0.70, v:0.50,
             extra:[{drv:'l1', h:0.20, hAdv:0.20, v:0.10}],
             src:'Labiomental sulcus : B-point 0.70 : 1'},
  {k:"Pog'", drv:'chin',     h:0.95, hAdv:0.95, v:0.90,
             src:'Soft-tissue pogonion : hard pogonion 0.90-1.00 : 1'},
  {k:"Gn'",  drv:'chin',     h:0.95, hAdv:0.95, v:0.92,
             src:'Soft-tissue gnathion : hard chin 0.90-1.00 : 1'},
  {k:"Me'",  drv:'chin',     h:0.90, hAdv:0.90, v:0.90,
             src:'Soft-tissue menton : hard menton 0.90-1.00 : 1, mainly vertical'},
  {k:'C',    drv:'mandible', h:0.25, hAdv:0.25, v:0.25,
             src:'Cervical point : the throat follows the mandible only weakly, 0.20-0.30 : 1'}
];
/* movement beyond these magnitudes (mm) leaves the range in which the published
   linear soft-tissue ratios were derived — the VTO then flags a caution */
const RATIO_VALID_MM = {retract:7, advance:5, vertical:6};
let RATIOS = JSON.parse(JSON.stringify(DEFAULT_RATIOS));
const DRIVER_FALLBACK = {chin:['chin','mandible'], mandible:['mandible','chin'], l1:['l1','mandible'], u1:['u1','maxilla'], maxilla:['maxilla']};

function buildRatioTable(){
  const t=$('ratioTable');
  t.innerHTML='<thead><tr><th>Soft point</th><th>Driver</th><th>H</th><th>V</th></tr></thead><tbody>'+
    RATIOS.map((r,i)=>`<tr><td title="${escapeHTML(r.src)}">${r.k}</td><td>${RT[r.drv].name.replace(/\s*\(.*\)/,'')}</td>
      <td><input type="number" step="0.05" min="0" max="1.2" data-i="${i}" data-f="h" value="${r.h}"></td>
      <td><input type="number" step="0.05" min="0" max="1.2" data-i="${i}" data-f="v" value="${r.v}"></td></tr>`).join('')+
    '</tbody>';
  t.querySelectorAll('input').forEach(inp=>{
    inp.addEventListener('change',()=>{
      RATIOS[+inp.dataset.i][inp.dataset.f]=parseFloat(inp.value)||0;
      if(inp.dataset.f==='h') RATIOS[+inp.dataset.i].hAdv=Math.min(RATIOS[+inp.dataset.i].hAdv, parseFloat(inp.value)||0);
      renderVTO();
    });
  });
}

/** displacement (px) of a driver group, from the transform of its representative landmark */
function driverDelta(drvId){
  const chain = DRIVER_FALLBACK[drvId]||[drvId];
  for(const id of chain){
    const r = regions.find(x=>x.type===id);
    if(!r) continue;
    const rep = RT[id].rep;
    const anchor = (rep && pts[rep]) ? pts[rep] : {x:r.cx, y:r.cy};
    const t = regionTransform(r)(anchor);
    return {x:t.x-anchor.x, y:t.y-anchor.y};
  }
  return {x:0,y:0};
}

/** full simulated landmark set + simulated soft outline */
function simulate(){
  const f=facing();
  const out = {};
  /* hard tissue: any landmark inside a region polygon rides with that region */
  for(const key in pts){
    if(key==='Cal1'||key==='Cal2'){ out[key]={...pts[key]}; continue; }
    let p = {...pts[key]};
    const isSoft = LMBY[key] && LMBY[key].g==='soft';
    if(!isSoft){
      for(const r of regions){
        if(pointInPoly(pts[key], r.poly)){ p = regionTransform(r)(pts[key]); break; }
      }
    }
    out[key]=p;
  }
  /* soft tissue: ratio-driven from the hard drivers, resolved along the anterior axis */
  const softDelta = {};
  RATIOS.forEach(rt=>{
    if(!pts[rt.k]) return;
    const acc = {x:0, y:0};
    /* a soft point may answer to more than one hard driver: Sn and Cm respond
       both to the maxilla (A-point) and, more weakly, to incisor movement, which
       is what actually changes the nasolabial angle and keeps the upper-lip base
       continuous with the nasal base on a large advancement. */
    const apply = (d, rh, rhAdv, rv)=>{
      if(!d || (!d.x && !d.y)) return;
      const ah = d.x*f;                                 // anterior component in px
      const ratioH = ah < 0 ? rh : (rhAdv!==undefined?rhAdv:rh);
      acc.x += (ratioH||0)*ah*f;
      acc.y += (rv||0)*d.y;
    };
    apply(driverDelta(rt.drv), rt.h, rt.hAdv, rt.v);
    (rt.extra||[]).forEach(x=>apply(driverDelta(x.drv), x.h, x.hAdv, x.v));
    softDelta[rt.k] = acc;
    out[rt.k] = {x:pts[rt.k].x+acc.x, y:pts[rt.k].y+acc.y};
  });
  /* glabella is a fixed cranial reference and never moves */
  if(pts['G']) out['G']={...pts['G']};
  /* ------------------------------------------------------------------
     Outline propagation (v8).

     v7 blended every bound landmark with a normalised raised-cosine weight
     (wx/ws). Normalisation makes the weights a partition of unity over
     *whichever anchors happen to be in range*, so a single moved anchor —
     say Pog' after a genioplasty — became the only contributor over a huge
     span and dragged the lips, nose and even the forehead forward with it.
     Moving U1 did the same thing in reverse. That is the "the whole face
     moves" report, and it is a property of the weighting, not of the ratios.

     v8 instead treats *every* bound soft-tissue landmark as an anchor, even
     when its displacement is zero, and interpolates the silhouette between
     the two anchors that bracket each node. An unmoved anchor therefore
     actively holds its part of the profile still. Anchors are grouped into
     anatomical zones (nasal, upper lip, lower lip, chin); within a zone the
     response varies smoothly, while across a zone boundary it is held flat
     and switched over a narrow transition band, so the nose stays near-rigid
     while the lips move and the chin cannot recruit the midface.
     ------------------------------------------------------------------ */
  const anchorKeys = Object.keys(softDelta).filter(kk=>pts[kk]);
  let softOut = softPts.map(n=>({...n}));
  let zoneReport = [];
  if(softPts.length>1 && anchorKeys.length){
    const S=[0];
    for(let i=1;i<softPts.length;i++) S.push(S[i-1]+dist(softPts[i-1],softPts[i]));
    const total=S[S.length-1]||1;
    const band = bandPx(total);
    /* bind each anchor to the nearest silhouette node, but never across an
       anatomically implausible gap (a chin anchor must not grab a lip node) */
    const maxBind = total*0.30;
    const anchors = [];
    anchorKeys.forEach(kk=>{
      let bi=-1, bd=Infinity;
      softPts.forEach((n,i)=>{ const d=dist(n, pts[kk]); if(d<bd){bd=d; bi=i;} });
      if(bi<0 || bd>maxBind) return;
      anchors.push({s:S[bi], node:bi, d:softDelta[kk], key:kk, zone:SOFT_ZONE[kk]||'other', gap:bd});
    });
    anchors.sort((a,b)=>a.s-b.s);
    /* keep one anchor per node position: closest binding wins */
    const dedup=[];
    anchors.forEach(a=>{
      const prev=dedup[dedup.length-1];
      if(prev && Math.abs(prev.s-a.s)<1e-6){ if(a.gap<prev.gap) dedup[dedup.length-1]=a; return; }
      dedup.push(a);
    });
    /* pinned ends: the cranial/forehead end and the throat end never move */
    const chain=[{s:S[0]-1e-6, d:{x:0,y:0}, zone:'_fixed', key:'(superior end)'}]
      .concat(dedup)
      .concat([{s:total+1e-6, d:{x:0,y:0}, zone:'_fixed', key:'(inferior end)'}]);

    /* ------------------------------------------------------------------
       v13 — monotone cubic (PCHIP) interpolation with zone compliance.

       v12 interpolated with a raised-cosine inside a zone and, across a zone
       boundary, held both sides flat and switched between them inside a narrow
       band. Because no soft anchor exists below Pog', the chin sat next to the
       hard-pinned throat end in a *different* zone, so the whole chin
       displacement was dumped into that narrow band — the visible step under
       the chin, worst in the vertical plane. The same rule put a kink between
       Sn (nasal) and UL (upper lip) on a large incisor advancement.

       v13 interpolates displacement along arc length with a Fritsch-Carlson
       monotone cubic: C1-continuous, passes exactly through every anchor, and
       provably cannot overshoot, so unmoved anchors still hold their tissue
       still while moved ones blend gradually. Rigidity is expressed as a
       per-zone compliance: where a stiff zone (nose, neck) meets a compliant
       one (lips, chin), a virtual anchor holds the stiff side quiet for the
       taper length so the transition happens inside the compliant tissue.
       ------------------------------------------------------------------ */
    const taper = band;
    const knots = [];
    for(let i=0;i<chain.length;i++){
      knots.push(chain[i]);
      const a=chain[i], b=chain[i+1];
      if(!b) break;
      const span=b.s-a.s;
      if(span<=1e-6 || a.zone===b.zone) continue;
      const moved=Math.hypot(b.d.x-a.d.x, b.d.y-a.d.y);
      if(moved<1e-6) continue;
      const ca=ZONE_COMPLIANCE[a.zone]!==undefined?ZONE_COMPLIANCE[a.zone]:0.5;
      const cb=ZONE_COMPLIANCE[b.zone]!==undefined?ZONE_COMPLIANCE[b.zone]:0.5;
      const lim=Math.min(taper, span*0.4);
      const hold=0.10;                       // bleed allowed into the stiff side
      if(ca < cb-0.12){
        knots.push({s:a.s+lim, zone:a.zone, virtual:true,
          d:{x:a.d.x+(b.d.x-a.d.x)*hold, y:a.d.y+(b.d.y-a.d.y)*hold}});
      } else if(cb < ca-0.12){
        knots.push({s:b.s-lim, zone:b.zone, virtual:true,
          d:{x:b.d.x+(a.d.x-b.d.x)*hold, y:b.d.y+(a.d.y-b.d.y)*hold}});
      }
    }
    knots.sort((p,q)=>p.s-q.s);
    const XS=knots.map(a=>a.s), YX=knots.map(a=>a.d.x), YY=knots.map(a=>a.d.y);
    const MX=pchipSlopes(XS,YX), MY=pchipSlopes(XS,YY);
    const deltaAt=s=>({x:pchipEval(XS,YX,MX,s), y:pchipEval(XS,YY,MY,s)});
    softOut = softPts.map((n,i)=>{ const d=deltaAt(S[i]); return {...n, x:n.x+d.x, y:n.y+d.y}; });
    zoneReport = dedup.map(a=>({
      key:a.key, zone:a.zone,
      dx: scaleMM ? a.d.x*scaleMM*facing() : null,
      dy: scaleMM ? a.d.y*scaleMM : null,
      boundNode: a.node, bindGapMM: scaleMM ? a.gap*scaleMM : null
    }));
  }
  lastZoneReport = zoneReport;
  return {points:out, outline:softOut, softDelta, zones:zoneReport};
}
/* anatomical zone of each bound soft-tissue landmark */
const SOFT_ZONE = {Pn:'nasal', Cm:'nasal', Sn:'nasal', "A'":'upperLip', UL:'upperLip', Sto:'upperLip',
  LL:'lowerLip', Si:'chin', "Pog'":'chin', "Gn'":'chin', "Me'":'submental', C:'neck'};
/* how readily each zone's tissue absorbs a neighbouring displacement:
   cartilage-supported nose and the tethered neck are stiff, lips and chin pad
   are compliant. Used to decide which side of a boundary the transition sits in. */
const ZONE_COMPLIANCE = {nasal:0.15, upperLip:0.85, lowerLip:0.85, chin:0.90,
  submental:0.60, neck:0.20, other:0.50, _fixed:0.05};

/* ---- Fritsch-Carlson monotone cubic (PCHIP) ------------------------------ */
function pchipSlopes(xs, ys){
  const n=xs.length, m=new Array(n).fill(0);
  if(n<2) return m;
  const h=[], dk=[];
  for(let i=0;i<n-1;i++){ h[i]=(xs[i+1]-xs[i])||1e-9; dk[i]=(ys[i+1]-ys[i])/h[i]; }
  for(let i=1;i<n-1;i++){
    if(dk[i-1]*dk[i]<=0){ m[i]=0; continue; }
    const w1=2*h[i]+h[i-1], w2=h[i]+2*h[i-1];
    m[i]=(w1+w2)/(w1/dk[i-1]+w2/dk[i]);
  }
  const endSlope=(d0,d1,h0,h1)=>{
    let t=((2*h0+h1)*d0-h0*d1)/(h0+h1);
    if(t*d0<=0) t=0;
    else if(d0*d1<=0 && Math.abs(t)>Math.abs(3*d0)) t=3*d0;
    return t;
  };
  if(n===2){ m[0]=dk[0]; m[1]=dk[0]; return m; }
  m[0]=endSlope(dk[0],dk[1],h[0],h[1]);
  m[n-1]=endSlope(dk[n-2],dk[n-3],h[n-2],h[n-3]);
  return m;
}
function pchipEval(xs, ys, ms, x){
  const n=xs.length;
  if(!n) return 0;
  if(x<=xs[0]) return ys[0];
  if(x>=xs[n-1]) return ys[n-1];
  let i=0; while(i<n-2 && x>xs[i+1]) i++;
  const h=(xs[i+1]-xs[i])||1e-9, t=(x-xs[i])/h, t2=t*t, t3=t2*t;
  return (2*t3-3*t2+1)*ys[i] + (t3-2*t2+t)*h*ms[i] + (-2*t3+3*t2)*ys[i+1] + (t3-t2)*h*ms[i+1];
}
let lastZoneReport = [];
/** transition-band width in pixels (slider is millimetres when calibrated) */
function bandPx(totalArc){
  const e=$('softBand');
  const mm = e ? Math.max(1,+e.value) : 6;
  if(scaleMM) return Math.min(totalArc*0.4, mm/scaleMM);
  return totalArc*0.06*(mm/6);
}
function softBand(){ const e=$('softBand'); return e ? Math.max(1,+e.value)/100 : 0.06; }
/** per-anchor influence, in millimetres, for the self-test surface */
function zoneInfluence(){ try{ simulate(); }catch(_){ } return lastZoneReport; }
/** the zone boundary arc positions, persisted with the case */
function zoneBoundaries(){ return {...SOFT_ZONE}; }
/** largest turn angle between consecutive segments — used to flag a kink */
function outlineKink(N){
  let worst=0;
  for(let i=1;i<N.length-1;i++){
    const a=sub(N[i],N[i-1]), b=sub(N[i+1],N[i]);
    const la=Math.hypot(a.x,a.y), lb=Math.hypot(b.x,b.y);
    if(la<1e-6||lb<1e-6) continue;
    const cosang=Math.max(-1,Math.min(1,(a.x*b.x+a.y*b.y)/(la*lb)));
    worst=Math.max(worst, Math.acos(cosang)*180/Math.PI);
  }
  return worst;
}

/* ==========================================================================
   VTO — RENDER
   ========================================================================== */
function movementSummary(r){
  const parts=[];
  if(Math.abs(r.dx)>=0.05) parts.push(`${r.dx>0?'+':''}${r.dx.toFixed(1)} mm ${r.dx>0?'advance':'setback'}`);
  if(Math.abs(r.dy)>=0.05) parts.push(`${Math.abs(r.dy).toFixed(1)} mm ${r.dy<0?'impaction':'inferior'}`);
  if(Math.abs(r.rot)>=0.05) parts.push(`${Math.abs(r.rot).toFixed(1)}° ${r.rot>0?'CW':'CCW'}`);
  return parts.join(' · ');
}
function regionMoved(r){ return Math.abs(r.dx)>=0.05 || Math.abs(r.dy)>=0.05 || Math.abs(r.rot)>=0.05; }

function renderVTO(){
  const layer=$('vtoLayer'), defs=$('vtoDefs');
  layer.innerHTML=''; defs.innerHTML='';
  if(peek){ layer.setAttribute('opacity',0); return; }
  const s=k();
  const showSim = $('vtoShow').checked && layers.vto;
  const op = (+$('vtoOpacity').value)/100;
  layer.setAttribute('opacity', op);
  const showRegions = layers.regions;

  /* draft polygon while drawing — nodes exist only until the polygon closes.
     The first point is a ringed start marker; it lights up teal when the
     pointer is inside the snap radius, so the closing target is unmistakable. */
  if(regionDraft && regionDraft.length){
    const t=defaultSmooth();
    if(regionDraft.length>2){
      layer.appendChild(el('path',{class:'region-draft', d:closedPath(regionDraft, t), 'stroke-width':1.4*s}));
    } else {
      layer.appendChild(el('polyline',{class:'region-draft', points:regionDraft.map(p=>`${p.x},${p.y}`).join(' '),
        fill:'none', 'stroke-width':1.4*s}));
    }
    regionDraft.forEach((p,i)=>{
      if(i===0){
        layer.appendChild(el('circle',{cx:p.x, cy:p.y, r:6*s, fill:'none',
          stroke: drawSnapHot?'#2fe3c6':'rgba(255,209,102,.55)', 'stroke-width':(drawSnapHot?1.4:0.8)*s}));
        const c=el('circle',{class:'draft-start'+(drawSnapHot?' hot':''), cx:p.x, cy:p.y, r:3.4*s, 'stroke-width':0.6*s});
        layer.appendChild(c);
      } else {
        layer.appendChild(el('circle',{cx:p.x, cy:p.y, r:2.2*s, fill:'#ffd166', stroke:'#0d1319','stroke-width':0.5*s}));
      }
    });
    const cnt=$('drawCount');
    if(cnt) cnt.textContent = regionDraft.length + (regionDraft.length===1?' point':' points') +
      (regionDraft.length>=3 ? ' — ready to close' : ' — at least 3 needed');
  }

  /* region cut pieces */
  const href = cephImage.getAttribute('href');
  if(showRegions) regions.forEach(r=>{
    const d = regionD(r);
    const cid='rgclip'+r.uid;
    const cp=el('clipPath',{id:cid});
    cp.appendChild(el('path',{d}));
    defs.appendChild(cp);
    const moved = regionMoved(r);

    if(showSim && moved){
      /* vacated bed: the surrounding film, blurred and darkened, so the cut reads
         as tissue that has been moved rather than a pasted block */
      if(href){
        if(!defs.querySelector('#vtoBlur')){
          const f=el('filter',{id:'vtoBlur', x:'-12%', y:'-12%', width:'124%', height:'124%'});
          f.appendChild(el('feGaussianBlur',{in:'SourceGraphic', stdDeviation:3.2}));
          defs.appendChild(f);
        }
        const bed=el('g',{'clip-path':`url(#${cid})`, opacity:0.85});
        bed.appendChild(el('image',{href, x:0, y:0, width:base.w, height:base.h, filter:'url(#vtoBlur)'}));
        bed.appendChild(el('path',{d, fill:'#0d1319', opacity:0.45, stroke:'none'}));
        layer.appendChild(bed);
      } else {
        layer.appendChild(el('path',{d, fill:'#0d1319', opacity:0.92, stroke:'none'}));
      }
      if(href){
        /* the clip path travels with the transform, so ONLY the polygon content moves */
        if(!defs.querySelector('#featherBlur')){
          const f=el('filter',{id:'featherBlur'});
          f.appendChild(el('feGaussianBlur',{in:'SourceGraphic', stdDeviation:1.1}));
          defs.appendChild(f);
        }
        const mid='rgmask'+r.uid;
        const mk=el('mask',{id:mid, maskUnits:'userSpaceOnUse', x:0, y:0, width:base.w, height:base.h});
        mk.appendChild(el('path',{d, fill:'#fff', filter:'url(#featherBlur)'}));
        defs.appendChild(mk);
        const g=el('g',{transform:regionTransformAttr(r)});
        g.appendChild(el('image',{href, x:0, y:0, width:base.w, height:base.h, mask:`url(#${mid})`}));
        layer.appendChild(g);
      }
      if($('vtoGhost').checked){
        layer.appendChild(el('path',{class:'region-orig', d, 'stroke-width':1.1*s}));
      }
      layer.appendChild(el('path',{class:'region-new', d, 'stroke-width':1.6*s, transform:regionTransformAttr(r)}));
    } else {
      layer.appendChild(el('path',{class:'region-outline', d, 'stroke-width':1.3*s,
        'stroke-dasharray': r.uid===editUID ? `${3*s} ${2.4*s}` : 'none'}));
    }

    /* delta signature: arrow from the original centroid to the moved centroid.
       The number itself lives in the readout, never on the radiograph. */
    if(moved && layers.vto){
      const t=regionTransform(r);
      const a={x:r.cx, y:r.cy}, b=t(a);
      if(dist(a,b)>0.6*s){
        const aid='arw'+r.uid;
        const mk=el('marker',{id:aid, viewBox:'0 0 10 10', refX:'8', refY:'5',
          markerWidth:5, markerHeight:5, orient:'auto-start-reverse'});
        mk.appendChild(el('path',{d:'M 0 0 L 10 5 L 0 10 z', fill:'#2fe3c6'}));
        defs.appendChild(mk);
        layer.appendChild(el('line',{class:'vto-arrow', x1:a.x,y1:a.y,x2:b.x,y2:b.y,stroke:'#2fe3c6','stroke-width':1.2*s,
          'marker-end':`url(#${aid})`}));
      }
    }

    /* vertex handles only for the region being edited */
    if(r.uid===editUID && showRegions){
      r.poly.forEach((q,i)=>{
        const h=el('circle',{class:'rg-handle', cx:q.x, cy:q.y, r:3.4*s, 'stroke-width':0.6*s});
        h.dataset.rgv=i;
        layer.appendChild(h);
      });
    }
  });

  /* silhouettes */
  if(softPts.length>1 && layers.vto){
    if($('vtoGhost').checked){
      layer.appendChild(el('path',{class:'vto-ghost', d:nodePath(softPts), 'stroke-width':1.5*s}));
    }
    if(showSim){
      const sim=simulate();
      layer.appendChild(el('path',{class:'vto-pred', d:nodePath(sim.outline), 'stroke-width':1.8*s}));
    }
  }
  /* node + bezier handle editing surface — only while the silhouette tool is active */
  const showDots = $('softGhostLine') && $('softGhostLine').checked;
  if(mode==='soft'||mode==='softedit'||showDots){
    if(softPts.length>1){
      layer.appendChild(el('path',{class:'soft-edit-line', d:nodePath(softPts), fill:'none',
        stroke:'#ffd166', 'stroke-width':1.2*s, opacity:.85}));
    }
    softPts.forEach((n,i)=>{
      if(mode==='softedit'){
        const a=ctrlIn(softPts,i), b=ctrlOut(softPts,i);
        if(i>0){
          layer.appendChild(el('line',{x1:n.x,y1:n.y,x2:a.x,y2:a.y,stroke:'#8fd6ff','stroke-width':0.6*s,opacity:.8}));
          const h=el('circle',{class:'soft-handle',cx:a.x,cy:a.y,r:2.4*s,fill:'#8fd6ff',stroke:'#0d1319','stroke-width':0.5*s});
          h.dataset.hIdx=i; h.dataset.hSide='1'; layer.appendChild(h);
        }
        if(i<softPts.length-1){
          layer.appendChild(el('line',{x1:n.x,y1:n.y,x2:b.x,y2:b.y,stroke:'#8fd6ff','stroke-width':0.6*s,opacity:.8}));
          const h2=el('circle',{class:'soft-handle',cx:b.x,cy:b.y,r:2.4*s,fill:'#8fd6ff',stroke:'#0d1319','stroke-width':0.5*s});
          h2.dataset.hIdx=i; h2.dataset.hSide='2'; layer.appendChild(h2);
        }
      }
      const c=el('circle',{class:'soft-node',cx:n.x,cy:n.y,r:(n.corner?2.9:2.6)*s,'stroke-width':0.5*s});
      if(i===softSel) c.setAttribute('fill','#7dffb0');
      layer.appendChild(c);
    });
  }


  /* predicted landmark positions */
  if(showSim && $('vtoMarkers').checked && (regions.length||softPts.length)){
    const sim=simulate();
    Object.keys(sim.points).forEach(kk=>{
      if(kk==='Cal1'||kk==='Cal2') return;
      if(dist(sim.points[kk], pts[kk])<0.4) return;
      layer.appendChild(el('circle',{cx:sim.points[kk].x, cy:sim.points[kk].y, r:2.2*s, fill:'#7dffb0', stroke:'#0d1319','stroke-width':0.5*s}));
      layer.appendChild(el('line',{x1:pts[kk].x,y1:pts[kk].y,x2:sim.points[kk].x,y2:sim.points[kk].y,
        stroke:'#7dffb0','stroke-width':0.7*s,'stroke-dasharray':`${2*s} ${2*s}`}));
    });
  }
}

/** keep the panel sliders in step when a region is dragged on the film */
function syncRegionInputs(r){
  try{ if(r && r.uid!==activeUID){ activeUID=r.uid; buildRegionList(); } renderReadout(); }catch(_){}
  const box=$('regionList');
  const card=box.querySelector(`[data-uid="${r.uid}"]`);
  if(!card) return;
  ['dx','dy','rot'].forEach(f=>{
    const a=card.querySelector(`[data-k="${f}"]`), b=card.querySelector(`[data-n="${f}"]`);
    if(a) a.value=r[f]; if(b) b.value=r[f];
  });
  const sum=card.querySelector('[data-sum]');
  if(sum) sum.innerHTML = regionMoved(r) ? `<b>Δ ${movementSummary(r)}</b>` : 'No movement prescribed yet.';
}

/** live, debounced recomputation so the outline and the numbers never drift apart */
function scheduleVTO(){
  clearTimeout(vtoTimer);
  vtoTimer=setTimeout(()=>{
    if(regions.length || softPts.length) computeVTO();
    scheduleAutosave();
  }, 160);
}

/* ==========================================================================
   VTO — AUTOROTATION
   ========================================================================== */
function computeAutorotation(){
  const info=$('autoRotInfo');
  const max = regions.find(r=>r.type==='maxilla');
  const man = regions.find(r=>r.type==='mandible');
  const cond = has('Co')?P('Co'):(has('Ar')?P('Ar'):null);
  if(!max || !man || !cond || !has('OcP')){
    info.textContent='Needs both a maxilla and a mandible region, a condylar landmark (Co or Ar) and the posterior occlusal point OcP.';
    return;
  }
  if(scaleMM===null){ info.textContent='Calibrate the radiograph first — autorotation is derived from a millimetre impaction.'; return; }
  if(Math.abs(max.dy)<0.05){ info.textContent='Set a vertical movement on the maxilla first (negative = impaction).'; return; }
  const armPx = dist(cond, P('OcP'));
  const armMM = armPx*scaleMM;
  if(armMM<5){ info.textContent='Condyle-to-molar distance is implausibly short — check Co / OcP.'; return; }
  /* the posterior contact follows the maxilla vertically; the mandible rotates
     about the condyle through the arc that this vertical change subtends */
  const theta = Math.asin(Math.max(-1,Math.min(1, max.dy/armMM)))*180/Math.PI;
  man.rot = +(theta*facing()).toFixed(2);
  man.cx = cond.x; man.cy = cond.y;
  const chin = regions.find(r=>r.type==='chin');
  if(chin){ chin.rot = man.rot; chin.cx = cond.x; chin.cy = cond.y; }
  info.innerHTML = `Autorotation <strong>${Math.abs(theta).toFixed(2)}°</strong> ${max.dy<0?'closing (counter-clockwise on the facing side)':'opening'} about ${has('Co')?'Co':'Ar'}, from a ${Math.abs(max.dy).toFixed(1)} mm ${max.dy<0?'impaction':'down-graft'} over a ${armMM.toFixed(1)} mm condyle-to-molar arm. Applied to the mandible${chin?' and chin':''} region.`;
  buildRegionList(); renderVTO();
}

/* ==========================================================================
   VTO — REPORT
   ========================================================================== */
let vtoResults=null;
function vtoGuardrails(){
  const w=[];
  if(scaleMM===null) w.push('The radiograph is not calibrated — millimetre movements cannot be applied and all region movements are ignored.');
  regions.forEach(r=>{
    const anterior = r.dx;
    if(Math.abs(anterior)>10) w.push(`${r.name}: ${Math.abs(anterior).toFixed(1)} mm sagittal movement exceeds the range in which published soft-tissue ratios were derived.`);
    if(Math.abs(r.dy)>8) w.push(`${r.name}: ${Math.abs(r.dy).toFixed(1)} mm vertical movement is beyond the usual surgical envelope — confirm feasibility.`);
    if((r.type==='u1'||r.type==='l1') && anterior>RATIO_VALID_MM.advance)
      w.push(`${r.name}: incisor advancement of ${anterior.toFixed(1)} mm exceeds ~${RATIO_VALID_MM.advance} mm; the lip drapes rather than follows and the published advancement ratios under-predict lip strain.`);
    if((r.type==='u1'||r.type==='l1') && anterior < -RATIO_VALID_MM.retract)
      w.push(`${r.name}: incisor retraction of ${Math.abs(anterior).toFixed(1)} mm exceeds ~6–7 mm, beyond which the lip response becomes non-linear and lip thickness no longer conserves — treat the predicted lip position as an over-estimate of retraction.`);
    if(!RT[r.type].rep && r.type!=='custom' && (r.dx||r.dy)) { /* molar regions have no landmark driver */ }
  });
  RATIOS.forEach(rt=>{
    const driven = regions.some(r=>DRIVER_FALLBACK[rt.drv].includes(r.type) && (r.dx||r.dy||r.rot));
    if(pts[rt.k] || !driven) return;
    const lm = LMBY[rt.k];
    if(lm && lm.opt)
      w.push(`${rt.k} (${lm.n}) is not placed — the prediction still runs, but placing it makes the ${SOFT_ZONE[rt.k]||''} contour follow the movement more faithfully.`);
    else
      w.push(`${rt.k} is not placed, so its soft-tissue response cannot be predicted.`);
  });
  /* the chin needs at least one anchor below Pog', otherwise the submental
     curve has nothing to decay against */
  if(regions.some(r=>(r.type==='chin'||r.type==='mandible') && (r.dx||r.dy||r.rot)) &&
     !pts["Me'"] && !pts["Gn'"] && !pts['C'])
    w.push("Chin movement with no anchor below soft pogonion — place Gn', Me' or the cervical point so the submental and throat contour tapers instead of being interpolated over the whole run.");
  if(regions.some(r=>r.type==='u1' && Math.abs(r.dx)>3) && !pts["A'"])
    w.push("Upper incisor movement over 3 mm with no A' (labial superior sulcus) placed — place it so the upper lip base transitions smoothly out of subnasale.");
  if(!softPts.length && regions.length) w.push('No soft-tissue outline traced — only the bound soft-tissue landmarks will move, not the full silhouette.');
  return w;
}
function computeVTO(){
  if(!results) results = computeAll();
  const sim = simulate();
  const savedPts = pts;
  pts = sim.points;
  const after = computeAll();
  pts = savedPts;
  vtoResults = {before:results, after, sim};

  const warns = vtoGuardrails();
  $('vtoWarn').innerHTML = warns.length
    ? '<strong>Check before you plan:</strong><ul style="margin:5px 0 0;padding-left:18px">'+warns.map(w=>`<li>${escapeHTML(w)}</li>`).join('')+'</ul>'
    : '';
  $('vtoOut').innerHTML = buildVTOHTML();
  renderReadout();
  renderVTO();
  return vtoResults;
}
function movementTable(){
  if(!regions.length) return '<p class="sub">No regions defined — nothing has been moved.</p>';
  return `<table><thead><tr><th>Region</th><th>Sagittal</th><th>Vertical</th><th>Rotation</th><th>Resultant</th></tr></thead><tbody>`+
    regions.map(r=>`<tr><td>${r.name}</td>
      <td>${r.dx>0?'+':''}${r.dx.toFixed(1)} mm ${r.dx>0?'(advance)':r.dx<0?'(setback)':''}</td>
      <td>${r.dy>0?'+':''}${r.dy.toFixed(1)} mm ${r.dy>0?'(down)':r.dy<0?'(up / impaction)':''}</td>
      <td>${r.rot>0?'+':''}${r.rot.toFixed(1)}°</td>
      <td>${Math.hypot(r.dx,r.dy).toFixed(1)} mm${regionMoved(r)?'':' — unchanged'}</td></tr>`).join('')+
    '</tbody></table>';
}
function buildVTOHTML(){
  if(!vtoResults) return '';
  const {before, after} = vtoResults;
  let html = `<h3>Prescribed movements</h3>${movementTable()}`;
  html += `<h3>Predicted cephalometric change</h3>`;
  SECTIONS.forEach(sec=>{
    const rows = sec.rows.filter(row=>{
      const a=before[row.key], b=after[row.key];
      return a!==null && b!==null && a!==undefined && b!==undefined && Math.abs(b-a)>0.05;
    });
    if(!rows.length) return;
    html += `<h4>${sec.title}</h4><table><thead><tr><th style="width:34%">Parameter</th><th>Norm</th><th>Pre</th><th>Predicted</th><th>Δ</th></tr></thead><tbody>`;
    rows.forEach(row=>{
      const a=before[row.key], b=after[row.key], d=b-a;
      const c=classify(row,b);
      html += `<tr><td>${row.name}</td><td class="sub">${row.normTxt}</td><td>${a.toFixed(row.digits)}</td>
        <td class="${c.cls}">${b.toFixed(row.digits)}</td><td>${d>0?'+':''}${d.toFixed(row.digits)}</td></tr>`;
    });
    html += '</tbody></table>';
  });
  html += `<h3>Soft-tissue response applied</h3><table><thead><tr><th>Point</th><th>Driver</th><th>H ratio</th><th>V ratio</th><th>Basis</th></tr></thead><tbody>`+
    RATIOS.filter(rt=>pts[rt.k]).map(rt=>`<tr><td>${rt.k}</td><td>${RT[rt.drv].name.replace(/\s*\(.*\)/,'')}</td>
      <td>${rt.h.toFixed(2)}${rt.hAdv!==rt.h?` / ${rt.hAdv.toFixed(2)} adv`:''}</td><td>${rt.v.toFixed(2)}</td>
      <td class="sub">${escapeHTML(rt.src)}</td></tr>`).join('')+'</tbody></table>';
  html += `<p class="sub">Method: hard-tissue regions are rigid transforms of the radiograph; bound soft-tissue landmarks move by the tabulated soft-to-hard ratios resolved along the anteroposterior axis of the film; the silhouette between them is interpolated by inverse-square distance weighting. Mandibular autorotation is solved geometrically about the condyle. Every parameter above is recomputed on the simulated landmark set through the same engine as the diagnostic report. A VTO is a planning approximation, not a prediction of the individual outcome.</p>`;
  return html;
}


/* ==========================================================================
   REPORT
   ========================================================================== */
function fmt(v,d,unit){
  if(v===null||v===undefined||Number.isNaN(v)) return null;
  return v.toFixed(d)+(unit&&unit!=='°'?' '+unit:unit==='°'?'°':'');
}
function classify(row,v){
  if(v===null||v===undefined||Number.isNaN(v)) return {txt: missingReason(row), cls:'v-na'};
  if(v<row.lo) return {txt:row.loTxt, cls:'v-low'};
  if(v>row.hi) return {txt:row.hiTxt, cls:'v-high'};
  return {txt:'Within normal range', cls:'v-norm'};
}
function missingReason(row){
  if(row.unit==='mm' && scaleMM===null) return 'Calibration required';
  return 'Landmarks not placed';
}
/* Graphical deviation bar.
   The normal range [row.lo, row.hi] is mapped to the shaded central third of the
   track, so one "band unit" = half the normal range (an SD-equivalent for the
   published ranges used here). The plotted segment runs from the range midpoint
   to the measured value, clamped to ±3 band units. */
function devBar(row,v){
  if(v===null||v===undefined||Number.isNaN(v)) return '<span class="devna">—</span>';
  const mid=(row.lo+row.hi)/2, half=(row.hi-row.lo)/2;
  if(!(half>0)) return '<span class="devna">—</span>';
  let d=(v-mid)/half;
  const clipped=Math.abs(d)>3; d=Math.max(-3,Math.min(3,d));
  const pct=x=>50+(x/3)*50;                       /* band units -> % of track */
  const a=pct(0), b=pct(d);
  const left=Math.min(a,b), width=Math.max(Math.abs(b-a),1.2);
  const cls=v<row.lo?'lo':v>row.hi?'hi':'ok';
  const title=`${v.toFixed(row.digits)} — ${d>0?'+':''}${d.toFixed(2)} band units from the midpoint of ${row.normTxt}${clipped?' (off scale)':''}`;
  return `<div class="devbar" title="${title}" role="img" aria-label="${title}">
    <div class="band"></div><div class="mid"></div>
    <div class="val ${cls}" style="left:${left}%;width:${width}%"></div></div>`;
}
function buildReportHTML(){
  const R=results;
  let html='';
  html += softTissueSynthesis(R);
  html += `<h3>Executive summary</h3><ul class="summary-list">${summaryPoints(R).map(s=>`<li>${s}</li>`).join('')}</ul>`;
  const missing = LM.filter(l=>!l.opt && !pts[l.k]).map(l=>l.a);
  html += `<p class="sub" style="margin-top:8px">Facing direction detected: <strong>${R._facing>0?'right':'left'}</strong> · Calibration: <strong>${R._calibrated?(1/scaleMM).toFixed(2)+' px/mm':'not applied — millimetre values suppressed'}</strong> · Norm pack: <strong>${packMeta().label}</strong>${missing.length?` · Missing required landmarks: <strong>${missing.join(', ')}</strong>`:' · All required landmarks placed'}</p>`;

  SECTIONS.forEach(sec=>{
    html += `<h3>${sec.title}</h3><table><thead><tr><th style="width:26%">Parameter</th><th style="width:10%">Analysis</th><th style="width:14%">Norm</th><th style="width:11%">Measured</th><th style="width:15%">Deviation</th><th>Interpretation</th></tr></thead><tbody>`;
    sec.rows.forEach(rawRow=>{
      const row=eff(rawRow);
      const v=R[row.key];
      const c=classify(row,v);
      const shown = fmt(v,row.digits,row.unit);
      html += `<tr><td>${row.name}</td><td class="sub">${row.analysis}</td><td>${row.normTxt}${row.unit==='mm'?' mm':row.unit==='%'?' %':'°'}${row._adj?'<span class="normadj" title="Substituted by the active norm pack">pack</span>':''}</td>
        <td class="${c.cls}">${shown===null?'—':shown}</td><td>${devBar(row,v)}</td><td>${c.txt}</td></tr>`;
    });
    html += `</tbody></table>`;
  });
  html += `<p class="sub">Norm pack in use: <strong>${packMeta().label}</strong>. ${packMeta().note}${packAdjustedKeys().length?` Rows marked <span class="normadj">pack</span> were judged against substituted values; every other row uses the composite default.`:''}</p>`;
  html += `<p class="sub">Deviation bars: the shaded centre third of each track is the published normal range for that parameter; the marker runs from the midpoint of that range to the measured value and is clipped at three band units.</p>`;
  return html;
}
function band(v,row){ if(v===null||v===undefined||Number.isNaN(v)) return null; return v<row.lo?'below':v>row.hi?'above':'within'; }
function rowFor(key){ for(const s of SECTIONS){ const r=s.rows.find(x=>x.key===key); if(r) return r; } return null; }
function q(key,d){ const v=results?results[key]:null; if(v===null||v===undefined||Number.isNaN(v)) return null;
  const row=eff(rowFor(key)); return `${v.toFixed(d===undefined?1:d)}${row&&row.unit==='mm'?' mm':row&&row.unit==='%'?'%':'°'} (norm ${row?row.normTxt:'—'})`; }
/* --------------------------------------------------------------------------
   Soft-tissue synthesis.
   Pulls the Schwarz profile type, the Holdaway strain reading and the lip
   response estimate into one place, because in isolation none of the three
   changes a treatment decision. */
function softTissueSynthesis(R){
  const bits = [];
  const ok = v => (v!==null && v!==undefined && !Number.isNaN(v));

  /* Schwarz: face type crossed with chin inclination gives his nine types. */
  if(ok(R.SchwarzSn) && ok(R.SchwarzField) && R.SchwarzField>0){
    const tol = R.SchwarzField/3;
    const face = R.SchwarzSn >  tol ? 'anteface'
               : R.SchwarzSn < -tol ? 'retroface' : 'average face';
    let chin = 'straight';
    if(ok(R.SchwarzPog)){
      chin = R.SchwarzPog >  tol ? 'slanting forwards'
           : R.SchwarzPog < -tol ? 'slanting backwards' : 'straight';
    }
    bits.push(`<strong>Schwarz profile field.</strong> The jaw profile field measures
      ${R.SchwarzField.toFixed(1)} mm, so the tolerance for a middle reading is
      ±${tol.toFixed(1)} mm. Subnasale sits ${fmtSigned(R.SchwarzSn)} mm from the nasion
      perpendicular, which places this profile as a <strong>${face}</strong>${
      ok(R.SchwarzPog) ? `, ${chin}` : ''}. Schwarz regarded a backward-slanting lower
      third with a retruded chin as the least favourable of the nine types.`);
  }

  /* Holdaway strain, and what it implies for the reliability of a lip prediction. */
  if(ok(R.ULstrain)){
    const strained  = R.ULstrain > 3;
    const redundant = R.ULstrain < -1;
    let read = strained
      ? 'the vermillion is appreciably thinner than the lip base, which is the classical sign of an upper lip stretched over protrusive incisors'
      : redundant
      ? 'the vermillion is thicker than the lip base, which Holdaway associated with lip redundancy from a short lower face rather than with strain'
      : 'the lip base and vermillion are comparable, so the upper lip is not under appreciable strain';
    const thin = ok(R.ULverm) && R.ULverm < 12;
    const reliable = strained || thin;
    bits.push(`<strong>Upper lip strain.</strong> Strain measures
      ${fmtSigned(R.ULstrain)} mm — ${read}.
      Oliver found that incisor retraction predicted vermillion movement closely in thin or
      strained lips (r = 0.82 to 0.92) but not at all reliably in thick, unstrained lips.
      On that basis the lip prediction below should be treated as
      <strong>${reliable ? 'reasonably dependable' : 'indicative only'}</strong> in this patient.`);
  }

  /* Lip response estimate. Ratio is a default, editable through the norm pack. */
  const ratio = (function(){
    try{ const c = customNorms(); return (c.__lipRatio && +c.__lipRatio.hi) || 0.6; }
    catch(_){ return 0.6; }
  })();
  bits.push(`<strong>Lip response estimate.</strong> This report uses
    <strong>${ratio.toFixed(2)} mm of upper lip retraction per mm of maxillary incisor
    retraction</strong>, the implant-referenced figure, which is the most methodologically
    controlled of the published values. Published ratios range widely — roughly 3.2:1 to
    1.5:1 for the upper lip and 1.8:1 to 0.4:1 for the lower — and at least one large study
    found lip thickness had no bearing on the ratio at all. Treat any single number as a
    planning aid, not a promise to the patient.`);

  if(ok(R.tvlPog) || ok(R.tvlULA)){
    bits.push(`<strong>True vertical line.</strong> Arnett places the true vertical through
      subnasale perpendicular to <em>natural head position</em>. Unless this film was taken and
      levelled in natural head position, the line here is built perpendicular to Frankfort
      instead, and every projection value carries that substitution. Arnett's harmony values
      are independent of where the vertical sits, so where the two disagree, prefer the
      harmony table.`);
  }

  if(!bits.length) return '';
  return `<h3>Soft-tissue synthesis</h3>` +
    bits.map(b=>`<p class="sub" style="margin:0 0 9px">${b}</p>`).join('');
}
function fmtSigned(v){ return (v>0?'+':'') + v.toFixed(1); }

function summaryPoints(R){
  const out=[];
  const say=(label,txt)=> out.push(`<strong>${label}:</strong> ${txt}`);

  /* --- sagittal skeletal --- */
  if(R.ANB!==null){
    const cls = R.ANB>NHI('ANB')?'Class II skeletal base':R.ANB<NLO('ANB')?'Class III skeletal base':'Class I skeletal base';
    const parts=[];
    parts.push(`ANB ${q('ANB')}`);
    if(R.Wits!==null) parts.push(`Wits ${q('Wits')}`);
    if(R.AtoNperp!==null) parts.push(`A to N-perpendicular ${q('AtoNperp')}`);
    if(R.MaxMandDiff!==null) parts.push(`maxillo-mandibular difference ${q('MaxMandDiff')}`);
    const maxJaw = R.SNA===null?null:(R.SNA>NHI('SNA')?'protrusive':R.SNA<NLO('SNA')?'retrusive':'orthognathic');
    const manJaw = R.SNB===null?null:(R.SNB>NHI('SNB')?'prognathic':R.SNB<NLO('SNB')?'retrognathic':'orthognathic');
    const agree = (R.Wits!==null && ((R.ANB>NHI('ANB'))===(R.Wits>NHI('Wits'))) === false && (R.ANB>NHI('ANB')||R.ANB<NLO('ANB')))
      ? ' ANB and Wits disagree, which usually means a rotated occlusal plane or a cranial-base effect on nasion — weight the Wits value.' : '';
    say('Sagittal skeletal relationship',
      `${cls} — ${parts.join(', ')}. The maxilla is ${maxJaw?maxJaw+' (SNA '+q('SNA')+')':'not assessed'} and the mandible is ${manJaw?manJaw+' (SNB '+q('SNB')+')':'not assessed'}.${agree}`);
  }
  /* --- vertical --- */
  if(R.FMA!==null||R.SNGoGn!==null){
    const hi=(R.FMA!==null&&R.FMA>NHI('FMA'))||(R.SNGoGn!==null&&R.SNGoGn>NHI('SNGoGn'));
    const lo=(R.FMA!==null&&R.FMA<NLO('FMA'))||(R.SNGoGn!==null&&R.SNGoGn<NLO('SNGoGn'));
    const parts=[];
    if(R.FMA!==null) parts.push(`FMA ${q('FMA')}`);
    if(R.SNGoGn!==null) parts.push(`SN-GoGn ${q('SNGoGn')}`);
    if(R.BjorkSum!==null) parts.push(`Björk sum ${q('BjorkSum')}`);
    if(R.Jarabak!==null) parts.push(`Jarabak ratio ${q('Jarabak')}`);
    if(R.LAFHpct!==null) parts.push(`lower anterior face height ${q('LAFHpct')}`);
    say('Vertical skeletal pattern',
      `${hi?'Hyperdivergent (vertical, clockwise-rotating) pattern':lo?'Hypodivergent (horizontal, counter-clockwise-rotating) pattern':'Normodivergent pattern'} — ${parts.join(', ')}. ${hi?'Expect a reduced overbite tendency, increased lower face height and limited anchorage for extrusive mechanics.':lo?'Expect a deep-bite tendency, strong musculature and favourable anchorage but resistance to bite opening.':'Vertical proportions are balanced.'}`);
  }
  /* --- dental compensation --- */
  if(R.U1SN!==null||R.IMPA!==null||R.Interincisal!==null){
    const u=R.U1SN===null?null:(R.U1SN>NHI('U1SN')?'proclined':R.U1SN<NLO('U1SN')?'retroclined':'normally inclined');
    const l=R.IMPA===null?null:(R.IMPA>NHI('IMPA')?'proclined':R.IMPA<NLO('IMPA')?'retroclined':'normally inclined');
    const parts=[];
    if(R.U1SN!==null) parts.push(`U1-SN ${q('U1SN')}`);
    if(R.U1NAmm!==null) parts.push(`U1 to N-A ${q('U1NAmm')}`);
    if(R.IMPA!==null) parts.push(`IMPA ${q('IMPA')}`);
    if(R.L1NBmm!==null) parts.push(`L1 to N-B ${q('L1NBmm')}`);
    if(R.Interincisal!==null) parts.push(`interincisal ${q('Interincisal')}`);
    const comp = (R.ANB!==null && R.IMPA!==null)
      ? (R.ANB>NHI('ANB') && R.IMPA>NHI('IMPA') ? ' The lower incisors are dentally compensating for the Class II skeletal base, so further proclination has little left to give.'
        : R.ANB<NLO('ANB') && R.IMPA<NLO('IMPA') ? ' The lower incisors are retroclined in compensation for the Class III base; decompensation will unmask the full skeletal discrepancy.'
        : '') : '';
    say('Dental compensation',
      `Upper incisors ${u||'not assessed'}, lower incisors ${l||'not assessed'} — ${parts.join(', ')}.${comp}`);
  }
  if(R.Overjet!==null||R.Overbite!==null){
    say('Incisor relationship',
      `${R.Overjet!==null?`Overjet ${q('Overjet')}`:'Overjet not available (calibration required)'}; ${R.Overbite!==null?`overbite ${q('Overbite')} — ${R.Overbite<NLO('Overbite')?'anterior open bite':R.Overbite>NHI('Overbite')?'deep bite':'normal bite depth'}`:'overbite not available'}. Both are projected onto the occlusal plane (Frankfort horizontal when the occlusal plane is not traced), not read off screen axes.`);
  }
  /* --- soft tissue --- */
  if(R.ULE!==null||R.LLE!==null||R.SoftConvexity!==null||R.Nasolabial!==null){
    const parts=[];
    if(R.SoftConvexity!==null) parts.push(`soft-tissue convexity ${q('SoftConvexity')}`);
    if(R.ULE!==null) parts.push(`upper lip ${q('ULE')} to the E-plane`);
    if(R.LLE!==null) parts.push(`lower lip ${q('LLE')}`);
    if(R.Nasolabial!==null) parts.push(`nasolabial angle ${q('Nasolabial')}`);
    if(R.ZAngle!==null) parts.push(`Z-angle ${q('ZAngle')}`);
    const lip = (R.ULE!==null&&R.LLE!==null)
      ? (R.ULE>-2||R.LLE>0 ? ' The lips are procumbent relative to Ricketts\' aesthetic plane — retraction mechanics or extraction would be expected to flatten the profile.'
        : (R.ULE<-6&&R.LLE<-4) ? ' The lips are already retrusive; further retraction risks profile flattening and a more obtuse nasolabial angle.'
        : ' Lip position is within the aesthetic range, so incisor position should be maintained.') : '';
    say('Soft-tissue profile', `${parts.join(', ')}.${lip}`);
  }
  /* --- explicit caveats --- */
  const missing = LM.filter(l=>!l.opt && l.g!=='calib' && !pts[l.k]).map(l=>l.a);
  if(missing.length) say('Data completeness', `${missing.length} required landmark${missing.length>1?'s are':' is'} still unplaced (${missing.join(', ')}), so any parameter that depends on ${missing.length>1?'them':'it'} is reported as unavailable rather than estimated.`);
  if(scaleMM===null) say('Calibration', 'The film is not calibrated, so every millimetre parameter (Wits, McNamara distances, overjet, overbite, face heights, lip-to-E-plane) is suppressed rather than reported in pixels.');
  if(!out.length) out.push('Not enough landmarks placed to summarise. Place at least S, N, A, B, Go and Me.');
  return out;
}

function doCompute(){
  results = computeAll();
  reportSection.innerHTML = buildReportHTML();
  lastNormPack = (typeof normPack!=='undefined') ? normPack : 'default';
  renderTracing();
  document.querySelectorAll('.tabs button').forEach(x=>x.setAttribute('aria-selected', x.id==='tab-rp'));
  document.querySelectorAll('.tabpanel').forEach(p=>p.hidden = p.id!=='panel-rp');
  activePanel='panel-rp'; renderTracing();
}

/* Rebuild the report in place without stealing focus or switching tabs.
   Safe to call before the first compute — it simply does nothing. */
let lastNormPack='default';
function renderReport(){
  if(!results) return;
  reportSection.innerHTML = buildReportHTML();
  renderTracing();
}

/* ==========================================================================
   EXPORT
   ========================================================================== */
function patientBlock(){
  const n=$('patientName').value||'—', a=$('patientAge').value||'—',
        s=$('patientSex').value||'—', id=$('patientId').value||'—';
  return {n,a,s,id, date:new Date().toLocaleString()};
}
function escapeHTML(s){ return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }

/* ==========================================================================
   V3 — EXPORT (tabbed, responsive, offline)
   ========================================================================== */
const BRAND_SVG = `<svg viewBox="0 0 300 90" width="120" height="36" aria-label="inKD"><g fill="#4a90e8"><circle cx="30" cy="45" r="26"/><rect x="30" y="39" width="72" height="12"/><rect x="96" y="30" width="13" height="45"/><rect x="96" y="12" width="13" height="12"/><path d="M120 30h13v8c4-6 10-9 17-9 12 0 20 8 20 21v25h-13V52c0-8-4-12-11-12s-13 5-13 14v21h-13z"/><path d="M186 12h14v27l26-27h17l-29 30 31 33h-18l-27-30v30h-14z"/><path d="M246 12h24c22 0 36 12 36 32s-14 31-36 31h-24zm14 12v39h10c14 0 22-7 22-20s-8-19-22-19z"/></g></svg>`;

/* Every exported figure is a clone of the live SVG, so several copies can sit in
   one document. Duplicate ids make every url(#…) reference resolve to the first
   copy — that is what made the radiograph look wrong in exports. Namespace all
   ids per clone and mirror the old id into a class so the layer CSS still works. */
let FIG_SEQ = 0;
function namespaceSVG(clone){
  const pfx = 'f'+(++FIG_SEQ)+'_';
  const map = {};
  clone.querySelectorAll('[id]').forEach(node=>{
    const old = node.getAttribute('id');
    map[old] = pfx+old;
    node.setAttribute('id', pfx+old);
    node.classList.add('L-'+old);
  });
  const URL_ATTRS = ['clip-path','mask','filter','fill','stroke','marker-end','marker-start','marker-mid','href','xlink:href'];
  clone.querySelectorAll('*').forEach(node=>{
    URL_ATTRS.forEach(a=>{
      const v = node.getAttribute(a);
      if(!v) return;
      if(v.startsWith('#') && map[v.slice(1)]) node.setAttribute(a, '#'+map[v.slice(1)]);
      else if(v.includes('url(#')){
        node.setAttribute(a, v.replace(/url\(#([^)]+)\)/g, (m,id)=> map[id] ? `url(#${map[id]})` : m));
      }
    });
  });
  return clone;
}
function figClone(){
  const clone = namespaceSVG(svg.cloneNode(true));
  clone.removeAttribute('id');
  clone.setAttribute('viewBox', `0 0 ${base.w} ${base.h}`);
  clone.setAttribute('width','100%');
  clone.removeAttribute('style');
  clone.querySelectorAll('.L-loupeLayer').forEach(e=>e.remove());
  clone.querySelectorAll('.lm-hit,.rg-handle,.soft-handle,.soft-node,.soft-edit-line').forEach(e=>e.remove());
  return clone;
}
function vtoSVGMarkup(){
  return new XMLSerializer().serializeToString(figClone());
}
function tracingOnlySVGMarkup(){
  const clone = figClone();
  clone.querySelectorAll('.L-imageLayer, image').forEach(e=>e.remove());
  return new XMLSerializer().serializeToString(clone);
}


const OVERLAY_CSS = `
  svg .lm-halo{fill:rgba(255,255,255,.10);stroke:rgba(255,255,255,.85);stroke-width:.8}
  svg .lm-core{stroke:#0d1319;stroke-width:.6}
  svg .lm-hit{display:none}
  svg .lm-tick{stroke:rgba(255,255,255,.9);stroke-width:.7}
  svg .lm-label{font-weight:700;paint-order:stroke;stroke:rgba(6,14,20,.85);stroke-linejoin:round}
  svg .trace-line{fill:none;stroke-linecap:round}
  svg .trace-arc{fill:none;stroke-width:1.1}
  svg .trace-label{font-weight:600;paint-order:stroke;stroke:rgba(6,14,20,.8);stroke-width:2.2;stroke-linejoin:round}
  svg .vto-ghost{fill:none;stroke:#ffb020;stroke-dasharray:5 4;opacity:.85}
  svg .vto-pred{fill:none;stroke:#2fe3c6;stroke-linejoin:round;stroke-linecap:round}
  svg .soft-node{fill:#ffd166;stroke:#0d1319;stroke-width:.5}
  svg .region-outline{fill:rgba(217,178,106,.05);stroke:#d9b26a;stroke-linejoin:round;stroke-linecap:round}
  svg .region-new{fill:rgba(47,227,198,.07);stroke:#2fe3c6;stroke-linejoin:round;stroke-linecap:round}
  svg .region-orig{fill:none;stroke:#ffb020;stroke-dasharray:5 4;opacity:.8}
  svg .region-draft{fill:rgba(255,209,102,.12);stroke:#ffd166;stroke-dasharray:4 3}
  svg .draft-start{display:none}
  svg .rg-handle{display:none}
  svg .delta-label{font-weight:700;paint-order:stroke;stroke:rgba(6,14,20,.85);stroke-linejoin:round}
  /* layer switches driven by classes on the figure wrapper */
  .fig.no-film svg .L-imageLayer{display:none}
  .fig.no-points svg .lm-halo,.fig.no-points svg .lm-core,.fig.no-points svg .lm-tick{display:none}
  .fig.no-labels svg .lm-label{display:none}
  .fig.no-trace svg .trace-line{display:none}
  .fig.no-arcs svg .trace-arc,.fig.no-arcs svg .trace-label{display:none}
  .fig.no-regions svg .region-outline,.fig.no-regions svg .region-new{display:none}
  .fig.no-vto svg .L-vtoLayer image,.fig.no-vto svg .vto-pred,.fig.no-vto svg .region-new,
  .fig.no-vto svg .vto-arrow,.fig.no-vto svg .L-vtoLayer line{display:none}
  .fig.no-ghost svg .region-orig,.fig.no-ghost svg .vto-ghost,.fig.no-ghost svg .delta-label{display:none}
  .layerctl{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:0 0 8px;font-size:12px}
  .layerctl button{border:1px solid #dbe5ee;background:#fff;border-radius:999px;padding:5px 11px;cursor:pointer;font-size:12px;font-weight:600;color:#5d7286}
  .layerctl button[aria-pressed=true]{background:#2d6cba;border-color:#2d6cba;color:#fff}
  .layerctl .sep{width:1px;height:20px;background:#dbe5ee;margin:0 4px}
  .layerctl select{border:1px solid #dbe5ee;border-radius:8px;padding:5px 8px;font-size:12px}
  .figlegend{display:flex;flex-wrap:wrap;gap:6px;font-size:11px;color:#5d7286;background:#fff;padding:6px 2px 0}
  .figlegend span{display:inline-flex;align-items:center;gap:5px}
  .figlegend i{display:block;width:16px;border-top-width:2.5px;border-top-style:solid}
`;
const EXPORT_CSS = `
  :root{--brand:#4a90e8;--brand-dark:#2d6cba;--line:#dbe5ee;--muted:#5d7286;--text:#162534}
  *{box-sizing:border-box}
  body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;
       color:var(--text);margin:0;padding:18px;line-height:1.5;background:#f4f7fb}
  .wrap{max-width:1180px;margin:0 auto;background:#fff;border:1px solid var(--line);border-radius:16px;padding:18px}
  .head{display:flex;gap:14px;align-items:center;border-bottom:2px solid var(--brand-dark);padding-bottom:10px;margin-bottom:12px;flex-wrap:wrap}
  .head h1{font-size:19px;margin:0}
  .sub{font-size:11.5px;color:var(--muted)}
  .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;font-size:12.5px;margin-bottom:14px}
  .grid div{background:#f4f8fb;border:1px solid #e0e9f1;border-radius:8px;padding:6px 9px}
  nav{display:flex;gap:6px;flex-wrap:wrap;background:#eaf1f8;padding:5px;border-radius:12px;margin-bottom:14px;position:sticky;top:0;z-index:5}
  nav button{flex:1 1 90px;border:none;background:transparent;padding:10px 8px;border-radius:9px;font-weight:600;
             color:var(--muted);cursor:pointer;font-size:13.5px}
  nav button[aria-selected=true]{background:#fff;color:var(--brand-dark);box-shadow:0 2px 8px rgba(16,36,52,.1)}
  section[hidden]{display:none}
  .cols{display:grid;grid-template-columns:minmax(0,1fr);gap:16px}
  @media(min-width:920px){.cols.split{grid-template-columns:minmax(0,46%) minmax(0,1fr)}}
  .pair{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px;margin:8px 0 14px}
  .pair .figure{position:static;width:100%}
  .figure{border:1px solid var(--line);border-radius:10px;background:#0d1319;padding:6px;position:sticky;top:64px}
  .figure svg{max-width:100%;width:100%;height:auto;display:block}
  .figcap{font-size:11px;color:var(--muted);background:#fff;padding:5px 2px 0}
  .tblwrap{overflow-x:auto;-webkit-overflow-scrolling:touch}
  table{width:100%;border-collapse:collapse;margin:6px 0 14px;font-size:12.5px;min-width:520px}
  th,td{border:1px solid var(--line);padding:6px 7px;text-align:left;vertical-align:top}
  th{background:#f2f7fb}
  h2{font-size:15.5px;margin:20px 0 6px;color:var(--brand-dark)}
  h3{font-size:14px;margin:16px 0 4px} h4{font-size:13px;margin:12px 0 2px;color:var(--brand-dark)}
  .v-low{color:#1a6fb0;font-weight:700}.v-high{color:#b5451c;font-weight:700}
  .v-norm{color:#1f7a48;font-weight:700}.v-na{color:#8fa1b1}
  /* graphical deviation bar — centre line is the norm midpoint, ±1 band edge = 1 SD-equivalent */
  .devbar{position:relative;height:12px;min-width:96px;background:#eef3f8;border:1px solid #dbe5ee;border-radius:3px;overflow:hidden}
  .devbar .mid{position:absolute;left:50%;top:0;bottom:0;width:1px;background:#9fb0c0}
  .devbar .band{position:absolute;top:0;bottom:0;left:33.3%;width:33.4%;background:#e6f2ea}
  .devbar .val{position:absolute;top:2px;height:8px;border-radius:2px;background:#2d6cba}
  .devbar .val.hi{background:#b5451c}.devbar .val.lo{background:#1a6fb0}.devbar .val.ok{background:#1f7a48}
  .devna{font-size:10.5px;color:#8fa1b1}
  .summary-list{padding-left:18px}
  .notes{white-space:pre-wrap;background:#f8fbfe;border:1px solid var(--line);border-radius:10px;padding:11px 13px;font-size:13px;min-height:40px}
  .warnbox{border:1px solid #f0d5ae;background:#fdf6ea;color:#8a5a12;border-radius:10px;padding:9px 11px;font-size:12.5px;margin:8px 0}
  .disc{font-size:11px;color:var(--muted);border-top:1px solid var(--line);margin-top:20px;padding-top:9px}
  .viewtoggle{display:flex;gap:8px;align-items:center;font-size:12px;color:var(--muted);margin-bottom:6px}
  .viewtoggle button{border:1px solid var(--line);background:#fff;border-radius:8px;padding:5px 9px;cursor:pointer;font-size:12px}
  .viewtoggle button[aria-pressed=true]{background:var(--brand);border-color:var(--brand);color:#fff}
  @media (max-width:640px){
    body{padding:8px} .wrap{padding:11px;border-radius:12px}
    .grid{grid-template-columns:1fr 1fr}
    .figure{position:static}
    .pair{grid-template-columns:minmax(0,1fr)}
  }
  @media print{
    @page{size:A4;margin:12mm}
    body{background:#fff;padding:0} .wrap{border:none;padding:0;max-width:none}
    nav,.viewtoggle,.layerctl{display:none !important}
    section[hidden]{display:block !important}
    section{page-break-before:always}
    section:first-of-type{page-break-before:avoid}
    .figure{position:static;page-break-inside:avoid;width:100%}
    /* explicit widths so a split/pair layout never collapses to a blank column */
    .cols.split{display:grid;grid-template-columns:48% 48%;gap:4%}
    .pair{display:grid;grid-template-columns:48% 48%;gap:4%;page-break-inside:avoid}
    table{min-width:0;font-size:9pt} tr{page-break-inside:avoid}
    .devbar{border:1px solid #999;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .devbar .val,.devbar .band,.devbar .mid{-webkit-print-color-adjust:exact;print-color-adjust:exact}
    h2,h3{page-break-after:avoid}
  }
`;
const EXPORT_JS = `
  (function(){
    var btns=[].slice.call(document.querySelectorAll('nav button'));
    btns.forEach(function(b){
      b.addEventListener('click',function(){
        btns.forEach(function(x){x.setAttribute('aria-selected', String(x===b));});
        [].slice.call(document.querySelectorAll('section[data-tab]')).forEach(function(s){
          s.hidden = s.dataset.tab !== b.dataset.tab;
        });
        window.scrollTo({top:0,behavior:'smooth'});
      });
    });
    var PRESETS={overlay:['film','points','labels','trace','arcs','regions','vto','ghost'],
                 before:['film','points','labels','trace','arcs','regions'],
                 after:['film','trace','arcs','regions','vto'],
                 film:['film'], trace:['points','labels','trace','arcs','regions'],
                 vto:['film','trace','regions','vto','ghost'], points:['film','points','labels']};
    [].slice.call(document.querySelectorAll('.layerctl')).forEach(function(ctl){
      var fig=document.getElementById(ctl.dataset.fig);
      var bs=[].slice.call(ctl.querySelectorAll('button[data-layer]'));
      function sync(){ bs.forEach(function(b){ fig.classList.toggle('no-'+b.dataset.layer, b.getAttribute('aria-pressed')!=='true'); }); }
      bs.forEach(function(b){ b.addEventListener('click',function(){
        b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed')!=='true')); sync(); }); });
      var sel=ctl.querySelector('[data-preset]');
      sel.addEventListener('change',function(){
        var on=PRESETS[sel.value]||[];
        bs.forEach(function(b){ b.setAttribute('aria-pressed', String(on.indexOf(b.dataset.layer)>=0)); });
        sync();
      });
      /* honour any preset classes baked in at export time */
      bs.forEach(function(b){ if(fig.classList.contains('no-'+b.dataset.layer)) b.setAttribute('aria-pressed','false'); });
      sync();
    });
    [].slice.call(document.querySelectorAll('[data-viewtoggle]')).forEach(function(group){
      var bs=[].slice.call(group.querySelectorAll('button'));
      bs.forEach(function(b){
        b.addEventListener('click',function(){
          bs.forEach(function(x){x.setAttribute('aria-pressed', String(x===b));});
          var host=document.getElementById(group.dataset.viewtoggle);
          [].slice.call(host.children).forEach(function(fig){
            fig.hidden = fig.dataset.view !== b.dataset.view;
          });
        });
      });
    });
  })();
`;

/* An exported figure must contain EVERY layer, whatever is switched off on
   screen — the reader toggles them in the report. Anything hidden by a live
   toggle is simply not rendered into the DOM, so it can never come back in the
   export. Render a complete overlay, serialise, then restore the live state. */
function withFullOverlay(fn){
  const prev = {
    tracingMode, mode, peek, labelMode, markerOpacity, filmState,
    layers:{...layers}, traceOn:{...traceOn},
    arcs:$('showArcs').checked, tracingOnly:$('tracingOnly').checked,
    vtoShow:$('vtoShow').checked, vtoGhost:$('vtoGhost').checked,
    gOp:$('globalOpacity').value, vOp:$('vtoOpacity').value
  };
  if(mode!=='idle') setMode('idle');
  tracingMode='always'; peek=false; labelMode='abbr'; markerOpacity=1;
  Object.keys(layers).forEach(kk=>layers[kk]=true);
  TRACES.forEach(t=>traceOn[t.id]=true);
  $('showArcs').checked=true; $('tracingOnly').checked=false;
  $('vtoShow').checked=true; $('vtoGhost').checked=true;
  $('globalOpacity').value=100; $('vtoOpacity').value=100;
  markerLayer.setAttribute('opacity',1); traceLayer.setAttribute('opacity',1);
  $('vtoLayer').setAttribute('opacity',1);
  renderMarkers(); renderTracing(); renderVTO();
  try{ return fn(); }
  finally{
    tracingMode=prev.tracingMode; peek=prev.peek; labelMode=prev.labelMode; markerOpacity=prev.markerOpacity;
    Object.assign(layers, prev.layers); Object.assign(traceOn, prev.traceOn);
    $('showArcs').checked=prev.arcs; $('tracingOnly').checked=prev.tracingOnly;
    $('vtoShow').checked=prev.vtoShow; $('vtoGhost').checked=prev.vtoGhost;
    $('globalOpacity').value=prev.gOp; $('vtoOpacity').value=prev.vOp;
    const gv=(+prev.gOp)/100;
    markerLayer.setAttribute('opacity',gv); traceLayer.setAttribute('opacity',gv);
    $('vtoLayer').setAttribute('opacity', gv*(+prev.vOp)/100);
    filmState=prev.filmState; if(typeof syncStateSwitch==='function') syncStateSwitch();
    renderMarkers(); renderTracing(); renderVTO(); applyLayers();
    if(prev.mode!=='idle') setMode(prev.mode);
  }
}

function buildExportDoc(){ return withFullOverlay(buildExportBody); }
function buildExportBody(){
  const p = patientBlock();
  const notes = $('caseNotes').value.trim();
  const vcomments = $('vtoComments').value.trim();
  const hasVTO = !!vtoResults;

  const LEGEND = `<div class="figlegend">
      <span><i style="border-top-color:#ffb020"></i>Original (pre-treatment)</span>
      <span><i style="border-top-color:#2fe3c6"></i>Moved region (post-VTO)</span>
      <span><i style="border-top-color:#ffb020;border-top-style:dashed"></i>Ghost of original profile</span>
      <span><i style="border-top-color:#2fe3c6"></i>Predicted profile</span>
    </div>`;

  const figure = (idBase, cls) => `
    <div class="layerctl" data-fig="${idBase}">
      <select data-preset>
        <option value="overlay">Preset: everything (tracing + VTO over the film)</option>
        <option value="before">Before — pre-treatment tracing</option>
        <option value="after">After — predicted result</option>
        <option value="film">Radiograph only</option>
        <option value="trace">Tracing only (no film)</option>
        <option value="vto">VTO overlay</option>
        <option value="points">Points only</option>
      </select>
      <span class="sep"></span>
      ${['film|Radiograph','points|Points','labels|Labels','trace|Tracing','arcs|Angles','regions|Regions','vto|VTO','ghost|Ghost + deltas']
        .map(o=>{const[id,lab]=o.split('|');return `<button data-layer="${id}" aria-pressed="true">${lab}</button>`}).join('')}
    </div>
    <div class="figure fig ${cls||''}" id="${idBase}">${vtoSVGMarkup()}
      <div class="figcap">Live SVG, fully offline — toggle any layer above or pick a preset.</div>
      ${LEGEND}
    </div>`;

  return `<div class="wrap">

  <div class="head">${BRAND_SVG}
    <div style="flex:1;min-width:200px">
      <h1>Cephalometric report${hasVTO?' &amp; Visual Treatment Objective':''}</h1>
      <div class="sub">inKD · Dr. Kartik Dholakia · generated ${p.date}</div>
    </div>
  </div>
  <div class="grid">
    <div><strong>Patient</strong><br>${escapeHTML(p.n)}</div>
    <div><strong>Age</strong><br>${escapeHTML(p.a)}</div>
    <div><strong>Sex</strong><br>${escapeHTML(p.s)}</div>
    <div><strong>Record</strong><br>${escapeHTML(p.id)}</div>
  </div>
  <nav role="tablist">
    <button data-tab="tracing" aria-selected="true">Tracing</button>
    <button data-tab="report" aria-selected="false">Ceph report</button>
    <button data-tab="vto" aria-selected="false">VTO</button>
    <button data-tab="notes" aria-selected="false">Notes</button>
  </nav>

  <section data-tab="tracing">
    <h2>Tracing</h2>
    ${figure('figTracing')}
  </section>

  <section data-tab="report" hidden>
    <div class="cols split">
      <div>${figure('figReport','no-vto no-ghost')}</div>
      <div><h2>Analysis</h2><div class="tblwrap-outer">${wrapTables(reportSection.innerHTML)}</div></div>
    </div>
  </section>

  <section data-tab="vto" hidden>
    <h2>Visual treatment objective</h2>
    ${hasVTO ? `<div class="pair">
        <div class="figure fig no-vto no-ghost">${vtoSVGMarkup()}<div class="figcap">Pre-treatment tracing</div></div>
        <div class="figure fig no-arcs">${vtoSVGMarkup()}<div class="figcap">Predicted (VTO) tracing</div></div>
      </div>
      <div class="cols split">
        <div>${figure('figVTO')}</div>
        <div>${wrapTables($('vtoReadout').innerHTML)}${wrapTables($('vtoOut').innerHTML)}
          ${$('vtoWarn').innerHTML?`<div class="warnbox">${$('vtoWarn').innerHTML}</div>`:''}
          <h3>VTO comments</h3><div class="notes">${escapeHTML(vcomments)||'<span class="sub">No comments recorded.</span>'}</div>
        </div>
      </div>` : '<p class="sub">No VTO was computed for this case.</p>'}
  </section>


  <section data-tab="notes" hidden>
    <h2>Case notes</h2>
    <div class="notes">${escapeHTML(notes)||'<span class="sub">No case notes recorded.</span>'}</div>
    <h3>Landmark coordinates</h3>
    <div class="tblwrap"><table><thead><tr><th>Landmark</th><th>Name</th><th>x</th><th>y</th></tr></thead><tbody>
      ${LM.filter(l=>pts[l.k]).map(l=>`<tr><td>${l.a}</td><td>${escapeHTML(l.n)}</td><td>${pts[l.k].x.toFixed(1)}</td><td>${pts[l.k].y.toFixed(1)}</td></tr>`).join('')}
    </tbody></table></div>
    <p class="sub">Calibration: ${scaleMM!==null?`${(1/scaleMM).toFixed(3)} px per mm`:'not applied — millimetre values were suppressed'}.</p>
  </section>

  <div class="disc"><strong>Disclaimer:</strong> Educational and clinical-support use only. Norms vary with age, sex, growth stage, ethnicity, radiographic technique and magnification; landmark identification error of ±0.5–2 mm is expected. A visual treatment objective is a planning approximation derived from population soft-tissue response ratios, not a prediction of the individual outcome. Clinical correlation is essential before diagnosis or treatment.</div>
</div>`;
}
function wrapTables(html){
  return html.replace(/<table/g,'<div class="tblwrap"><table').replace(/<\/table>/g,'</table></div>');
}


/* ==========================================================================
   CONTROLS
   ========================================================================== */
$('fileInput').addEventListener('change', e=>{
  const file=e.target.files[0]; if(!file) return;
  const reader=new FileReader();
  reader.onload=ev=>{
    const img=new Image();
    img.onload=()=>{
      const maxW=1000;
      const s = img.width>maxW ? maxW/img.width : 1;
      base={w:Math.round(img.width*s), h:Math.round(img.height*s)};
      [cephImage,loupeImage].forEach(el=>{
        el.setAttribute('href',ev.target.result);
        el.setAttribute('width',base.w); el.setAttribute('height',base.h);
      });
      resetView(); renderMarkers(); renderTracing(); renderVTO();
    };
    img.src=ev.target.result;
  };
  reader.readAsDataURL(file);
});
function calibFail(msg){ calibInfo.textContent=msg; calibInfo.classList.add('cal-err'); }
$('applyCalib').addEventListener('click',()=>{
  if(!has('Cal1','Cal2')){ calibFail('Place Cal1 and Cal2 on the radiograph first.'); return; }
  const mm=parseFloat($('calibDistance').value);
  if(!mm||mm<=0){ calibFail('Enter a valid known distance in millimetres.'); return; }
  const px=dist(P('Cal1'),P('Cal2'));
  if(px<3){ calibFail('Calibration points are too close together — spread them further apart.'); return; }
  scaleMM = mm/px;
  calibInfo.classList.remove('cal-err');
  calibInfo.textContent = `Calibrated: ${(1/scaleMM).toFixed(3)} px/mm (${px.toFixed(1)} px = ${mm} mm). Millimetre parameters unlocked.`;
  updateStatus();
  if(results) doCompute();
  /* recalibration is non-destructive: refresh any existing simulation in place */
  try{ if(typeof simulate==='function' && softPts && softPts.length>1) simulate(); }catch(e){}
  try{ renderVTO(); renderReadout(); }catch(e){}
  document.dispatchEvent(new CustomEvent('ceph:calibration'));
});
/* zoom / fit / undo live only in the floating dock on the film — the duplicate
   sidebar copies present in v7 have been removed. */
$('prevLm').addEventListener('click',()=>setCurrent(current-1));
$('nextLm').addEventListener('click',()=>setCurrent(current+1));
$('delLm').addEventListener('click',()=>removePoint(LM[current].k));
$('clearAll').addEventListener('click',()=>{
  if(!confirm('Remove every placed landmark?')) return;
  pts={}; order=[]; scaleMM=null; results=null; vtoResults=null;
  softPts=[]; regions=[]; regionDraft=null; donePlotting=false; refreshDoneBtn();
  calibInfo.textContent='Waiting for calibration.'; reportSection.innerHTML='';
  $('vtoOut').innerHTML=''; $('vtoWarn').innerHTML=''; buildRegionList(); updateSoftInfo();
  editUID=null; history=[]; future=[];
  layers.points=true; layers.labels=true; applyLayers();
  storeClear();
  renderMarkers(); renderTracing(); renderVTO(); setCurrent(0); updateStatus();
});
$('labelMode').addEventListener('change',e=>{ labelMode=e.target.value; rescaleMarkers(); });
$('markerOpacity').addEventListener('input',e=>{
  markerOpacity=e.target.value/100;
  markerLayer.querySelectorAll('.lm-group').forEach(g=>g.setAttribute('opacity',markerOpacity));
});
$('loupeToggle').addEventListener('change',e=>{ loupeOn=e.target.checked; if(!loupeOn) hideLoupe(); });
$('showArcs').addEventListener('change',renderTracing);
$('tracingOnly').addEventListener('change',e=>{
  $('imageLayer').style.display = e.target.checked ? 'none' : '';
  svg.style.background = e.target.checked ? '#101820' : '#0d1319';
});
$('traceAll').addEventListener('click',()=>{
  TRACES.forEach(t=>traceOn[t.id]=true);
  $('traceToggles').querySelectorAll('input').forEach(i=>i.checked=true); renderTracing();
});
$('traceNone').addEventListener('click',()=>{
  TRACES.forEach(t=>traceOn[t.id]=false);
  $('traceToggles').querySelectorAll('input').forEach(i=>i.checked=false); renderTracing();
});
$('computeBtn').addEventListener('click',doCompute);
$('computeBtnMirror')&&$('computeBtnMirror').addEventListener('click',()=>$('computeBtn').click());
$('computeVTOMirror')&&$('computeVTOMirror').addEventListener('click',()=>$('vtoCompute')&&$('vtoCompute').click());
$('exportHTMLMirror')&&$('exportHTMLMirror').addEventListener('click',()=>$('exportHTML')&&$('exportHTML').click());
$('copyBtnMirror')&&$('copyBtnMirror').addEventListener('click',()=>$('copyBtn')&&$('copyBtn').click());

/* ==========================================================================
   V3 — WIRING
   ========================================================================== */
/* mode chip + tracing gate controls */
$('tracingMode').addEventListener('change', e=>{ tracingMode=e.target.value; renderTracing(); });
$('donePlot').addEventListener('click', ()=>{
  donePlotting=!donePlotting; refreshDoneBtn();
  /* finishing the plot clears the dots off the film so the smooth tracing reads cleanly */
  layers.points = !donePlotting;
  layers.labels = !donePlotting;
  applyLayers();
  $('viewerHint').textContent = donePlotting
    ? 'Points hidden for a clean tracing — hover or tap near a point to reveal it, or press Resume plotting.'
    : '';
});

/* landmark tool */
$('placeTool').addEventListener('click', ()=>{ setMode(mode==='place'?'idle':'place'); renderVTO(); });

/* soft tissue */
$('softDraw').addEventListener('click', ()=>{ setMode(mode==='soft'?'idle':'soft'); renderVTO(); });
$('softEdit').addEventListener('click', ()=>{ setMode(mode==='softedit'?'idle':'softedit'); renderVTO(); });
$('softFinish').addEventListener('click', softFinish);
$('softClear').addEventListener('click', ()=>{ pushHistory(); softPts=[]; updateSoftInfo(); renderVTO(); });
$('softBand').addEventListener('input', ()=>{ renderVTO(); renderReadout(); scheduleVTO(); });
$('softSmooth').addEventListener('input', ()=>{ renderVTO(); updateSoftInfo(); });
$('softGhostLine').addEventListener('change', renderVTO);

/* regions — draw only; the role decides which soft-tissue driver the region feeds */
(function(){
  const sel=$('regionRole');
  REGION_TYPES.forEach(r=>{ const o=document.createElement('option'); o.value=r.id; o.textContent=r.name; sel.appendChild(o); });
  sel.value='custom';
  sel.addEventListener('change', ()=>{ regionRole=sel.value; });
})();
$('drawClose').addEventListener('click', ()=>{
  if(mode==='region') regionFinish();
  else if(mode==='soft'||mode==='softedit') softFinish();
  else setMode('idle');
});
$('drawUndoPt').addEventListener('click', ()=>{
  if(mode==='region' && regionDraft && regionDraft.length){ regionDraft.pop(); renderVTO(); }
  else if(mode==='soft' && softPts.length){ softPts.pop(); updateSoftInfo(); renderVTO(); }
  else undo();
});
$('drawCancel').addEventListener('click', ()=>{
  if(mode==='region'){ regionDraft=null; }
  setMode('idle'); renderVTO();
});
$('regionDraw').addEventListener('click', ()=>{
  if(mode==='region'){ regionFinish(); return; }
  regionRole = $('regionRole').value;
  regionDraft=[]; setMode('region'); renderVTO();
});
/* ---- stage accordion --------------------------------------------------
   Every sidebar section becomes a collapsible stage and only one stage per
   tab is open at a time, so no panel is ever a long scroll. Opening a stage
   scrolls its header to the top of the panel. */
function initAccordion(){
  document.querySelectorAll('.tabpanel .section').forEach((sec,i)=>{
    if(sec.classList.contains('acc')) return;
    const h=sec.querySelector('h3'); if(!h) return;
    sec.classList.add('acc');
    if(!sec.dataset.stage) sec.dataset.stage = (sec.closest('.tabpanel')||{id:'p'}).id + '-' + i;
    const body=document.createElement('div'); body.className='acc-body';
    while(h.nextSibling) body.appendChild(h.nextSibling);
    sec.appendChild(body);
    h.setAttribute('role','button'); h.setAttribute('tabindex','0');
    const toggle=()=>openStage(sec, !sec.classList.contains('open'));
    h.addEventListener('click', e=>{ if(e.target.closest('.help-icon')) return; toggle(); });
    h.addEventListener('keydown', e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); toggle(); } });
  });
  /* open the first stage of each tab */
  document.querySelectorAll('.tabpanel').forEach(p=>{
    const first=p.querySelector('.section.acc');
    if(first) openStage(first, true);
  });
}
function openStage(sec, on){
  const panel=sec.closest('.tabpanel');
  if(on && panel) panel.querySelectorAll('.section.acc.open').forEach(s=>{ if(s!==sec) s.classList.remove('open'); });
  sec.classList.toggle('open', !!on);
  if(on) sec.scrollIntoView({block:'nearest'});
}
function openStageById(id){
  const sec=document.querySelector(`.section.acc[data-stage="${id}"]`);
  if(!sec) return false;
  const panel=sec.closest('.tabpanel');
  if(panel){
    const btn=document.querySelector(`.tabs button[data-panel="${panel.id}"]`);
    if(btn) btn.click();
  }
  openStage(sec, true); return true;
}
function currentStageId(){
  const open=document.querySelector('.tabpanel:not([hidden]) .section.acc.open');
  return open ? open.dataset.stage : null;
}
initAccordion();

$('autoRot').addEventListener('click', computeAutorotation);
$('ratioReset').addEventListener('click', ()=>{ RATIOS=JSON.parse(JSON.stringify(DEFAULT_RATIOS)); buildRatioTable(); renderVTO(); });
['vtoShow','vtoGhost','vtoMarkers'].forEach(id=>$(id).addEventListener('change', renderVTO));
$('vtoOpacity').addEventListener('input', renderVTO);
$('vtoCompute').addEventListener('click', computeVTO);
$('vtoReset').addEventListener('click', ()=>{
  regions.forEach(r=>{ r.dx=0; r.dy=0; r.rot=0; });
  buildRegionList(); renderVTO();
  if(vtoResults) computeVTO();
});

/* v4 — layer visibility bar */
$('layerBar').querySelectorAll('button[data-layer]').forEach(b=>{
  b.addEventListener('click',()=>{
    const id=b.dataset.layer;
    layers[id]=!layers[id];
    filmState='custom'; syncStateSwitch();
    applyLayers();
  });
});

/* v9 — Before / After / Overlay film state.
   Before  = the untreated film and tracing only.
   After   = the simulated result only (no ghost, no original outlines).
   Overlay = both, in the before / after colour language. */
let filmState='overlay';
function syncStateSwitch(){
  const sw=$('stateSwitch'); if(!sw) return;
  sw.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed', String(b.dataset.state===filmState)));
}
function setFilmState(st){
  filmState=st;
  const show=$('vtoShow'), ghost=$('vtoGhost');
  if(st==='before'){ layers.vto=false; layers.regions=true; if(show) show.checked=false; if(ghost) ghost.checked=true; }
  if(st==='after'){ layers.vto=true; layers.regions=true; if(show) show.checked=true; if(ghost) ghost.checked=false; }
  if(st==='overlay'){ layers.vto=true; layers.regions=true; if(show) show.checked=true; if(ghost) ghost.checked=true; }
  syncStateSwitch(); applyLayers();
}
$('stateSwitch').querySelectorAll('button').forEach(b=>{
  b.addEventListener('click', ()=>setFilmState(b.dataset.state));
});

$('globalOpacity').addEventListener('input', e=>{
  const v=(+e.target.value)/100;
  markerLayer.setAttribute('opacity', v);
  traceLayer.setAttribute('opacity', v);
  $('vtoLayer').setAttribute('opacity', v*(+$('vtoOpacity').value)/100);
});
$('keysBtn').addEventListener('click', ()=>$('keysPop').classList.toggle('open'));
$('zdPan').addEventListener('click', ()=>setPanMode(!panMode));
$('zdUndo').addEventListener('click', undo);
$('zdRedo').addEventListener('click', redo);
$('smoothDefault').addEventListener('input', ()=>{ if(regionDraft) renderVTO(); });

/* mobile bottom sheet */
$('sheetHandle').addEventListener('click', ()=>document.body.classList.toggle('sheet-open'));

/* zoom dock */
(function(){
  const pad=$('nudgePad'); if(!pad) return;
  pad.addEventListener('click', e=>{
    const b=e.target.closest('button'); if(!b) return;
    if(b.id==='nudgeCoarse'){ b.setAttribute('aria-pressed', b.getAttribute('aria-pressed')==='true'?'false':'true'); return; }
    const n=b.getAttribute('data-n'); if(!n) return;
    const [dx,dy]=n.split(',').map(Number); nudgeBy(dx,dy);
  });
})();
$('zdIn').addEventListener('click',()=>zoomAt(0.8));
$('zdOut').addEventListener('click',()=>zoomAt(1.25));
$('zdReset').addEventListener('click',resetView);

/* exports */
/* A file download can fail three ways offline: the object URL is blocked, the
   anchor click is swallowed (iOS standalone), or the payload is too large for a
   data URI. Try each in turn and tell the user plainly if none worked. */
function downloadBlob(content, type, filename){
  try{
    const blob=new Blob([content],{type});
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a');
    a.href=url; a.download=filename; a.rel='noopener';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),8000);
    return true;
  }catch(err){
    try{
      const a=document.createElement('a');
      a.href='data:'+type+';charset=utf-8,'+encodeURIComponent(content);
      a.download=filename; document.body.appendChild(a); a.click(); a.remove();
      return true;
    }catch(err2){
      try{
        const w=window.open('', '_blank');
        if(w){ w.document.write(content); w.document.close(); return true; }
      }catch(_){}
      alert('This browser blocked the download. Nothing was lost — use ⌘/Ctrl+S on the report tab, or try a different browser.');
      return false;
    }
  }
}
function ensureComputed(){ if(!results) doCompute(); }
$('exportHTML').addEventListener('click', ()=>{
  ensureComputed();
  const p=patientBlock();
  const doc=`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>inKD cephalometric report — ${escapeHTML(p.n)}</title>
<style>${EXPORT_CSS}${OVERLAY_CSS}</style>
<style>
:root{--font-ui:'Instrument Sans','IBM Plex Sans',sans-serif;--font-body:'IBM Plex Sans',sans-serif;--bg:#f4f1ea;--panel:#fbfaf7;--line:#d8d2c7;--text:#1f2428;--muted:#66717b;--accent:#0e6b6f;--accent2:#164b57}
html,body{background:var(--bg)!important;color:var(--text)!important}
body{font-family:var(--font-body)!important}
button,.btn,.chip,select,input,textarea{border-radius:12px!important}
.tabs button[aria-selected="true"], .btn.success, .btn.primary, .viewtoggle button[aria-pressed="true"], .layerctl button[aria-pressed="true"]{background:var(--accent)!important;border-color:var(--accent)!important;color:#fff!important}
.section,.card,.acc,.sheet,.panel,.popover,.wrap,.figure,.tblwrap{background:var(--panel)!important;border-color:var(--line)!important;box-shadow:0 10px 30px rgba(20,28,36,.06)!important;border-radius:16px!important}
input,select,textarea{background:#fff!important;border:1px solid var(--line)!important;color:var(--text)!important}
button,.btn,h1,h2,h3,h4,.brand,.title{font-family:var(--font-ui)!important}
</style>

<style>
.report-action-bar{display:flex;flex-wrap:wrap;gap:10px;margin:10px 0 14px;padding:10px;background:#f7f4ee;border:1px solid #d8d2c7;border-radius:14px;position:sticky;top:8px;z-index:4}
.report-action-bar .btn{min-height:40px;display:inline-flex;align-items:center;justify-content:center}
</style>
</head><body>${buildExportDoc()}<script>${EXPORT_JS}<\/script></body></html>`;
  downloadBlob(doc,'text/html',`inkd-ceph-report-${(p.n||'patient').replace(/\W+/g,'_')}.html`);
});
const PRINT_FIG_CLASS = {
  overlay:'', film:'no-points no-labels no-trace no-arcs no-regions no-vto no-ghost',
  trace:'no-film', vto:'no-arcs', both:''
};
$('printBtn').addEventListener('click', ()=>{ $('printModal').classList.add('show'); });
$('pmCancel').addEventListener('click', ()=>{ $('printModal').classList.remove('show'); });
$('printModal').addEventListener('click', e=>{ if(e.target===$('printModal')) $('printModal').classList.remove('show'); });
$('pmGo').addEventListener('click', ()=>{
  ensureComputed();
  const opt={
    figure:$('pmFigure').value,
    report:$('pmCephReport').checked, vto:$('pmVTO').checked,
    notes:$('pmNotes').checked, coords:$('pmCoords').checked
  };
  $('printModal').classList.remove('show');
  $('printRoot').innerHTML=`<style>${EXPORT_CSS}${OVERLAY_CSS}</style>${buildPrintDoc(opt)}`;
  setTimeout(()=>window.print(), 60);
});

function buildPrintDoc(opt){ return withFullOverlay(()=>buildPrintBody(opt)); }
function buildPrintBody(opt){
  const p=patientBlock();
  const fig = opt.figure==='both'
    ? `<div class="pair"><div class="figure fig ${PRINT_FIG_CLASS.film}">${vtoSVGMarkup()}<div class="figcap">Radiograph</div></div>
       <div class="figure fig no-film">${vtoSVGMarkup()}<div class="figcap">Tracing</div></div></div>`
    : `<div class="figure fig ${PRINT_FIG_CLASS[opt.figure]||''}">${vtoSVGMarkup()}<div class="figcap">${
        opt.figure==='film'?'Cephalogram':opt.figure==='trace'?'Vector tracing':opt.figure==='vto'?'VTO simulation over the radiograph':'Tracing over the radiograph'}</div></div>`;
  const hasVTO=!!vtoResults;
  const vtoPair = hasVTO ? `<div class="pair">
      <div class="figure fig no-vto no-ghost">${vtoSVGMarkup()}<div class="figcap">Pre-treatment tracing</div></div>
      <div class="figure fig no-arcs">${vtoSVGMarkup()}<div class="figcap">Predicted (VTO) tracing</div></div>
    </div>` : '';
  return `<div class="wrap">
    <div class="p-head head">${BRAND_SVG}<div><h1>Cephalometric report${hasVTO&&opt.vto?' &amp; VTO':''}</h1>
      <div class="sub p-meta">inKD · Dr. Kartik Dholakia · ${p.date}</div></div></div>
    <div class="grid"><div><strong>Patient</strong><br>${escapeHTML(p.n)}</div><div><strong>Age</strong><br>${escapeHTML(p.a)}</div>
      <div><strong>Sex</strong><br>${escapeHTML(p.s)}</div><div><strong>Record</strong><br>${escapeHTML(p.id)}</div></div>
    ${fig}
    ${opt.report?`<h2>Analysis</h2>${wrapTables(reportSection.innerHTML)}`:''}
    ${opt.vto&&hasVTO?`<h2>Visual treatment objective</h2>${vtoPair}${wrapTables($('vtoReadout').innerHTML)}${wrapTables($('vtoOut').innerHTML)}
        ${$('vtoWarn').innerHTML?`<div class="warnbox">${$('vtoWarn').innerHTML}</div>`:''}
        ${$('vtoComments').value.trim()?`<h3>VTO comments</h3><div class="notes">${escapeHTML($('vtoComments').value.trim())}</div>`:''}`:''}
    ${opt.notes&&$('caseNotes').value.trim()?`<h2>Case notes</h2><div class="notes">${escapeHTML($('caseNotes').value.trim())}</div>`:''}
    ${opt.coords?`<h2>Landmark coordinates</h2><div class="tblwrap"><table><thead><tr><th>Landmark</th><th>Name</th><th>x</th><th>y</th></tr></thead><tbody>
      ${LM.filter(l=>pts[l.k]).map(l=>`<tr><td>${l.a}</td><td>${escapeHTML(l.n)}</td><td>${pts[l.k].x.toFixed(1)}</td><td>${pts[l.k].y.toFixed(1)}</td></tr>`).join('')}
      </tbody></table></div>`:''}
    <p class="sub">Calibration: ${scaleMM!==null?`${(1/scaleMM).toFixed(3)} px per mm`:'not applied — millimetre values were suppressed'}.</p>
    <div class="disc"><strong>Disclaimer:</strong> Educational and clinical-support use only. Norms vary with age, sex, growth stage, ethnicity and technique; a VTO is a planning approximation from population soft-tissue response ratios, not an individual prediction.</div>
  </div>`;
}
$('copyBtn').addEventListener('click', async ()=>{
  ensureComputed();
  try{ await navigator.clipboard.writeText(reportSection.innerText); $('copyBtn').textContent='Copied ✓'; }
  catch(e){ $('copyBtn').textContent='Copy failed'; }
  setTimeout(()=>$('copyBtn').textContent='Copy summary',1600);
});

/* session save / load — full round trip (v8 payload, opens v6 / v7 files) */
function sessionData(){
  return {
    app:'inKD CCA', author:'Dr. Kartik Dholakia', version:8, savedAt:new Date().toISOString(),
    patient:patientBlock(), scaleMM, base, points:pts, order,
    image:cephImage.getAttribute('href')||'',
    soft:softPts.map(n=>({x:n.x,y:n.y})), softNodes:softPts,
    bandMM:(+$('softBand').value), softSmooth:softSmoothing(), zones:zoneBoundaries(),
    regions, ratios:RATIOS,
    notes:$('caseNotes').value, vtoComments:$('vtoComments').value,
    report:{figure:$('pmFigure').value, tables:$('pmCephReport').checked, vto:$('pmVTO').checked,
            notes:$('pmNotes').checked, coords:$('pmCoords').checked},
    ui:{tracingMode, donePlotting, labelMode, traceOn, layers:{...layers}, stage:currentStageId(),
        view:{...viewBox}, smoothDefault:(+$('smoothDefault').value), editUID, activeUID}
  };
}
function scheduleAutosave(){
  clearTimeout(autosaveTimer);
  autosaveTimer=setTimeout(()=>{
    try{ storeSave(sessionData()); }catch(_){}
  }, 1200);
}
function loadCase(d){
  if(!d || d.app!=='inKD CCA') throw new Error('not an inKD case file');
  if(d.version && d.version>8) throw new Error('this file was written by a newer version of inKD CCA');
  /* v6 / v7 stored a global blend fraction; v8 uses a transition-band width in mm */
  if(d.bandMM!==undefined && $('softBand')) $('softBand').value = Math.max(2,Math.min(20,+d.bandMM));
  else if((d.bandWidth!==undefined||d.blendZone!==undefined) && $('softBand')) $('softBand').value = 6;
  if(d.softSmooth!==undefined && $('softSmooth')) $('softSmooth').value = Math.round(d.softSmooth*100);
  if(d.report){
    if(d.report.figure) $('pmFigure').value=d.report.figure;
    $('pmCephReport').checked = d.report.tables!==false;
    $('pmVTO').checked    = d.report.vto!==false;
    $('pmNotes').checked  = d.report.notes!==false;
    $('pmCoords').checked = !!d.report.coords;
  }
  if(d.image){ cephImage.setAttribute('href',d.image); loupeImage.setAttribute('href',d.image); }
  if(d.base){ base=d.base;
    [cephImage,loupeImage].forEach(im=>{ im.setAttribute('width',base.w); im.setAttribute('height',base.h); }); }
  pts = d.points||{}; scaleMM = (d.scaleMM===undefined?null:d.scaleMM); order = d.order||Object.keys(pts);
  softPts = (d.softNodes && d.softNodes.length) ? d.softNodes.map(n=>({
      x:n.x, y:n.y, h1:n.h1||null, h2:n.h2||null, name:n.name||'', corner:!!n.corner
    })) : (d.soft||[]).map(p=>mkNode(p.x,p.y));
  regions = (d.regions||[]).map(r=>({...r,
    role: r.role || (r.type && r.type!=='custom' ? r.type : 'custom'),
    type: r.type || 'custom'}));
  regions.forEach(r=>{ if(r.smooth===undefined) r.smooth=0; if(!RT[r.role]) { r.role='custom'; r.type='custom'; } if(!r.name) r.name=RT[r.role].name; });
  regionUID = regions.reduce((m,x)=>Math.max(m,x.uid||0),0)+1;
  if(d.ratios) RATIOS = d.ratios;
  if(d.patient){ $('patientName').value=d.patient.n==='—'?'':d.patient.n; $('patientAge').value=d.patient.a==='—'?'':d.patient.a;
    $('patientSex').value=d.patient.s==='—'?'':d.patient.s; $('patientId').value=d.patient.id==='—'?'':d.patient.id; }
  $('caseNotes').value = d.notes||'';
  $('vtoComments').value = d.vtoComments||'';
  if(d.ui){
    tracingMode = d.ui.tracingMode||'auto'; $('tracingMode').value=tracingMode;
    donePlotting = !!d.ui.donePlotting; refreshDoneBtn();
    if(d.ui.labelMode){ labelMode=d.ui.labelMode; $('labelMode').value=labelMode; }
    if(d.ui.traceOn) Object.keys(d.ui.traceOn).forEach(id=>{
      traceOn[id]=d.ui.traceOn[id];
      const lab=$('traceToggles').querySelector(`[data-tid="${id}"] input`); if(lab) lab.checked=traceOn[id];
    });
    if(d.ui.layers) Object.keys(layers).forEach(kk=>{ if(kk in d.ui.layers) layers[kk]=!!d.ui.layers[kk]; });
    if(d.ui.smoothDefault!==undefined) $('smoothDefault').value=d.ui.smoothDefault;
    if(d.ui.stage) openStageById(d.ui.stage);
    editUID = d.ui.editUID||null;
    activeUID = d.ui.activeUID||null;
  }
  calibInfo.textContent = scaleMM!==null ? `Loaded calibration: ${(1/scaleMM).toFixed(3)} px/mm.` : 'Waiting for calibration.';
  results=null; vtoResults=null; reportSection.innerHTML=''; $('vtoOut').innerHTML=''; $('vtoWarn').innerHTML='';
  history=[]; future=[];
  buildRatioTable(); buildRegionList(); updateSoftInfo();
  resetView();
  if(d.ui && d.ui.view && d.ui.view.width){ viewBox={...d.ui.view}; updateViewBox(); }
  renderMarkers(); renderTracing(); applyLayers(); updateStatus(); renderReadout();
  if(regions.length||softPts.length) computeVTO();
}
function saveCaseFile(){
  let json;
  try{ json = JSON.stringify(sessionData()); }
  catch(err){ alert('Could not build the case file: '+(err.message||err)); return; }
  const name = `inkd-case-${(patientBlock().n||'patient').replace(/\W+/g,'_')}.inkd.json`;
  /* 1 — normal object-URL download */
  try{
    const blob=new Blob([json],{type:'application/json'});
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a');
    a.href=url; a.download=name; a.rel='noopener';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),8000);
    $('saveSession').textContent='Saved ✓';
    setTimeout(()=>$('saveSession').textContent='Save case (.inkd.json)',1800);
    return;
  }catch(err){ /* fall through */ }
  /* 2 — data-URL fallback for restricted / embedded browsers */
  try{
    const a=document.createElement('a');
    a.href='data:application/json;charset=utf-8,'+encodeURIComponent(json);
    a.download=name; a.target='_blank'; document.body.appendChild(a); a.click(); a.remove();
    return;
  }catch(err){ /* fall through */ }
  /* 3 — clipboard of last resort, with a visible message */
  try{ navigator.clipboard.writeText(json);
    alert('This browser blocked the download. The full case JSON has been copied to your clipboard — paste it into a text file and save it as '+name+'.');
  }catch(err){ alert('Could not save the case file in this browser: '+(err.message||err)); }
}
$('saveSession').addEventListener('click', saveCaseFile);
$('loadSession').addEventListener('change',e=>{
  const f=e.target.files[0]; if(!f) return;
  const r=new FileReader();
  r.onload=ev=>{
    try{ loadCase(JSON.parse(ev.target.result)); }
    catch(err){ alert('Could not read that case file: '+(err.message||'unrecognised format')+'.\nOpen a .inkd.json file saved by this app.'); }
  };
  r.readAsText(f);
  e.target.value='';
});

/* autosave restore */
/* IndexedDB reads are async, so the restore bar appears a beat after load
   rather than blocking first paint. */
Promise.resolve(storeLoad()).then(d=>{
  if(!d || !d.points || !Object.keys(d.points).length) return;
  const bar=$('restoreBar');
  const when = d.savedAt ? new Date(d.savedAt).toLocaleString() : 'earlier';
  $('restoreTxt').textContent = `Unsaved case ${d.patient && d.patient.n && d.patient.n!=='—' ? '“'+d.patient.n+'” ' : ''}from ${when} found on this device${d.imageDropped?' (radiograph not stored — re-upload the film)':''}.`;
  bar.classList.add('show');
  $('restoreYes').addEventListener('click',()=>{ try{ loadCase(d); }catch(err){ alert('Could not restore that case.'); } bar.classList.remove('show'); });
  $('restoreNo').addEventListener('click',()=>{ storeClear(); bar.classList.remove('show'); });
}).catch(()=>{});

/* ==========================================================================
   INIT
   ========================================================================== */
buildSelect(); buildTraceUI(); buildRatioTable(); buildRegionList(); updateSoftInfo();
setMode('idle'); refreshDoneBtn(); setCurrent(0); updateStatus(); updateViewBox(); renderVTO(); renderReadout(); applyLayers();

/* expose a tiny surface for automated self-test */
/* ==========================================================================
   BRIDGE
   ==========================================================================
   Everything in this file above lives inside a closure. Later <script> blocks
   are separate scripts and cannot see any of it, so anything they legitimately
   need is published here explicitly rather than assumed to be global. */
window.INKD = {
  get SECTIONS(){ return SECTIONS; },
  get results(){ return results; },
  rowFor, eff, classify, fmt, doCompute, renderReport, renderVTO,
  get buildReportHTML(){ return buildReportHTML; },
  set buildReportHTML(fn){ buildReportHTML = fn; },
  get buildVTOHTML(){ return buildVTOHTML; },
  set buildVTOHTML(fn){ buildVTOHTML = fn; },
  get normPack(){ return normPack; },
  set normPack(v){ normPack = v; renderReport(); },
  NORM_PACKS, packMeta, customNorms, saveCustomNorms,
  setFilmState, get filmState(){ return filmState; }
};

window.__ceph = {
  set:(k,x,y)=>place(k,x,y),
  calibrate:(mm)=>{ const px=dist(P('Cal1'),P('Cal2')); scaleMM=mm/px; updateStatus(); },
  /* single source of truth for every calibration readout in the UI shell */
  isCalibrated:()=>scaleMM!==null,
  calState:()=>({
    calibrated: scaleMM!==null,
    pxPerMm: scaleMM!==null ? 1/scaleMM : null,
    hasPoints: has('Cal1','Cal2'),
    px: has('Cal1','Cal2') ? dist(P('Cal1'),P('Cal2')) : null
  }),
  compute:()=>{ results=computeAll(); return results; },
  report:()=>{ doCompute(); return reportSection.innerHTML.length; },
  soft:(arr)=>{ softPts=arr.map(p=>mkNode(p[0],p[1])); updateSoftInfo(); renderVTO(); },
  softNodes:()=>softPts.map(n=>({x:n.x,y:n.y,name:n.name})),
  simulate:()=>simulate(),
  /* zone influence in mm at each bound soft-tissue anchor */
  zones:()=>zoneInfluence(),
  /* draw-only region creation: role + explicit polygon */
  region:(role,poly,dx,dy,rot)=>{
    addRegion(role, poly.map(q=>({x:q[0],y:q[1]})));
    const r=regions[regions.length-1]; r.dx=dx||0; r.dy=dy||0; r.rot=rot||0;
    buildRegionList(); renderVTO(); return r;
  },
  removeRegion:(uid)=>{ deleteRegion(uid); return regions.length; },
  vto:()=>{ const v=computeVTO(); return {warn:$('vtoWarn').innerText.length, out:$('vtoOut').innerHTML.length,
    ob:{before:v.before.Overjet, after:v.after.Overjet}}; },
  exportDoc:()=>{ ensureComputed(); return buildExportDoc(); },
  session:()=>sessionData(),
  load:(d)=>loadCase(d),
  drawRegion:(role,poly)=>{ regionRole=role; regionDraft=poly.map(q=>({x:q[0],y:q[1]})); regionFinish();
    return regions[regions.length-1]; },
  regions:()=>regions,
  layers:()=>({...layers, peek}),
  path:(N)=>nodePath(N||softPts),
  undo, redo,
  setLayer:(id,on)=>{ layers[id]=on; applyLayers(); },
  mode:(m)=>setMode(m),
  /* viewport helpers used by the marquee-zoom tool */
  setViewRect:(x,y,w,h)=>{
    const ar = base.h/base.w;
    if(w<4||h<4) return;
    /* keep the film aspect ratio so the radiograph is never distorted */
    const cx=x+w/2, cy=y+h/2;
    if(h/w < ar) h = w*ar; else w = h/ar;
    viewBox={x:cx-w/2, y:cy-h/2, width:w, height:h};
    updateViewBox();
  },
  fitView:()=>resetView(),
  getMode:()=>mode
};

/* ==========================================================================
   v15 — ANALYSIS COMPLETENESS, COMPOSITE ANALYSES, VERBAL INFERENCE
   Inserted inside the application closure, so it shares pts / scaleMM /
   results / SECTIONS with the engine. computeAll() itself is untouched.
   ========================================================================== */
const V15 = { reportHooks: [], lastSim: null, stale: false };
window.__v15 = V15;

/* landmarks that are flagged "optional" in the dictionary but each unlock
   whole parameters — surfaced as *recommended* rather than silently skipped */
const V15_RECOMMENDED = {
  'Ba': ['NSBa'],
  'Co': ['CoA','CoGn','MaxMandDiff'],
  'Ar': ['NSAr','SArGo','ArGoMe','BjorkSum','NGoAr']
};

/* cache the simulation so the photograph can be warped by the same field */
const _v15_simulate = simulate;
simulate = function(){
  const s = _v15_simulate.apply(this, arguments);
  try{
    V15.lastSim = {
      before: softPts.map(n=>({x:n.x, y:n.y})),
      after: (s && s.outline ? s.outline : []).map(n=>({x:n.x, y:n.y})),
      softDelta: s ? s.softDelta : null
    };
    document.dispatchEvent(new CustomEvent('ceph:simulated'));
  }catch(_){}
  return s;
};

/* report goes stale whenever the inputs change */
const _v15_place = place, _v15_removePoint = removePoint;
place = function(){ const r=_v15_place.apply(this, arguments); v15MarkStale(); return r; };
removePoint = function(){ const r=_v15_removePoint.apply(this, arguments); v15MarkStale(); return r; };
function v15MarkStale(){
  if(!results) return;
  V15.stale = true;
  const b = document.getElementById('v15Stale');
  if(b) b.classList.add('show');
}
function v15ClearStale(){
  V15.stale = false;
  const b = document.getElementById('v15Stale');
  if(b) b.classList.remove('show');
}

/* ---------- why is a value blank? ---------- */
function v15RowNeeds(key){
  const need = {
    SNA:['S','N','A'], SNB:['S','N','B'], ANB:['S','N','A','B'], SNPog:['S','N','Pog'],
    Wits:['A','B','OcA','OcP'], AtoNperp:['N','Po','Or','A'], PogToNperp:['N','Po','Or','Pog'],
    FacialAngle:['Po','Or','N','Pog'], Convexity:['N','A','Pog'], ABPlane:['N','Pog','A','B'],
    NSBa:['N','S','Ba'], CoA:['Co','A'], CoGn:['Co','Gn'], MaxMandDiff:['Co','A','Gn'],
    SNGoGn:['S','N','Go','Gn'], SNGoMe:['S','N','Go','Me'], FMA:['Po','Or','Go','Me'],
    MLNL:['Go','Me','ANS','PNS'], PPFH:['ANS','PNS','Po','Or'], OPSN:['OcA','OcP','S','N'],
    OPFH:['OcA','OcP','Po','Or'], YAxis:['Po','Or','S','Gn'], SNGn:['S','N','Gn'],
    NSAr:['N','S','Ar'], SArGo:['S','Ar','Go'], ArGoMe:['Ar','Go','Me'],
    BjorkSum:['N','S','Ar','Go','Me'], NGoAr:['N','Go','Ar'], NGoMe:['N','Go','Me'],
    UAFHpct:['N','ANS','Me'], LAFHpct:['N','ANS','Me'], Jarabak:['S','Go','N','Me'],
    TAFHmm:['N','Me'], PFHmm:['S','Go'],
    U1SN:['U1i','U1a','S','N'], U1PP:['U1i','U1a','ANS','PNS'], U1NAang:['U1i','U1a','N','A'],
    U1NAmm:['U1i','N','A'], IMPA:['L1i','L1a','Go','Me'], FMIA:['L1i','L1a','Po','Or'],
    L1NBang:['L1i','L1a','N','B'], L1NBmm:['L1i','N','B'], PogNBmm:['Pog','N','B'],
    Interincisal:['U1i','U1a','L1i','L1a'], Overjet:['U1i','L1i'], Overbite:['U1i','L1i'],
    Nasolabial:['Cm','Sn','UL'], ULE:['Pn',"Pog'",'UL'], LLE:['Pn',"Pog'",'LL'],
    SoftConvexity:['G','Sn',"Pog'"], TotalConvexity:['G','Pn',"Pog'"],
    Labiomental:['LL','Si',"Pog'"], ZAngle:['Po','Or',"Pog'",'UL','LL']
  }[key] || [];
  return need.filter(k=>!pts[k]);
}
function v15Reason(row){
  const missing = v15RowNeeds(row.key);
  if(missing.length) return {kind:'landmarks', txt:'needs '+missing.join(', '), missing};
  if(row.unit==='mm' && scaleMM===null) return {kind:'calibration', txt:'needs calibration', missing:[]};
  return {kind:'unknown', txt:'not computable from the placed points', missing:[]};
}
function v15Availability(){
  const R = results || {};
  const rows = SECTIONS.flatMap(s=>s.rows);
  const blank = rows.filter(r=>{ const v=R[r.key]; return v===null||v===undefined||Number.isNaN(v); });
  const need = {};
  let calibCount = 0;
  blank.forEach(r=>{
    const why = v15Reason(r);
    if(why.kind==='calibration'){ calibCount++; return; }
    why.missing.forEach(k=>{ (need[k]=need[k]||[]).push(r.name); });
  });
  const total = rows.length, got = total-blank.length;
  let html = `<h3>Parameter availability</h3>`;
  html += `<div class="v15-avail"><div class="v15-availbar"><i style="width:${(got/total*100).toFixed(1)}%"></i></div>
    <p><strong>${got} of ${total}</strong> parameters computed${blank.length?` · ${blank.length} unavailable`:' · complete analysis'}.</p></div>`;
  if(!blank.length){
    html += `<p class="sub">Every parameter in every section is populated. Nothing is being estimated or substituted unless calibration or landmarks are missing, in which case the report explicitly says so.</p>`;
    return html;
  }
  html += `<table><thead><tr><th style="width:24%">What is missing</th><th style="width:14%">Type</th><th>Parameters it unlocks</th></tr></thead><tbody>`;
  if(calibCount) html += `<tr><td><strong>Millimetre calibration</strong></td><td class="sub">Scale</td>
    <td>${calibCount} millimetre parameter${calibCount>1?'s':''} (Wits, McNamara distances, face heights, overjet, overbite, lip-to-E-plane). Place Cal1/Cal2 and apply a known distance.</td></tr>`;
  Object.keys(need).sort().forEach(k=>{
    const l = LMBY[k];
    html += `<tr><td><strong>${k}</strong> — ${l?l.n:''}</td><td class="sub">${l&&l.opt?'Recommended':'Required'} landmark</td><td>${need[k].join(' · ')}</td></tr>`;
  });
  html += `</tbody></table>`;
  const recMissing = Object.keys(V15_RECOMMENDED).filter(k=>!pts[k]);
  if(recMissing.length) html += `<p class="sub"><strong>Recommended landmarks not placed: ${recMissing.join(', ')}.</strong> They are listed as optional in the landmark panel, but each one carries whole parameters — Ba the cranial base angle, Co the McNamara effective lengths, Ar the Jarabak/Björk angular set. Placing all three completes the analysis.</p>`;
  return html;
}

/* ---------- composite analyses ---------- */
function v15Val(key){
  const R = results || {};
  const v = R[key];
  if(v===null||v===undefined||Number.isNaN(v)) return null;
  return v;
}
function v15Cell(key){
  const row = rowFor(key);
  const v = v15Val(key);
  if(!row) return `<td colspan="4" class="sub">—</td>`;
  const c = classify(row,v);
  const shown = fmt(v,row.digits,row.unit);
  const blank = shown===null ? `<span class="v15-why">${v15Reason(row).txt}</span>` : shown;
  return `<td>${row.normTxt}${row.unit==='mm'?' mm':row.unit==='%'?' %':'°'}</td>
          <td class="${c.cls}">${blank}</td><td>${devBar(row,v)}</td><td>${shown===null?'—':c.txt}</td>`;
}
function v15Block(title, source, keys, note){
  const present = keys.filter(k=>rowFor(k));
  let html = `<h4 class="v15-h4">${title} <span class="sub">· ${source}</span></h4>`;
  html += `<table><thead><tr><th style="width:26%">Parameter</th><th style="width:14%">Norm</th><th style="width:11%">Measured</th><th style="width:15%">Deviation</th><th>Interpretation</th></tr></thead><tbody>`;
  present.forEach(k=>{ const row=rowFor(k); html += `<tr><td>${row.name}</td>${v15Cell(k)}</tr>`; });
  html += `</tbody></table>`;
  if(note) html += `<p class="sub">${note}</p>`;
  return html;
}
function v15Composites(){
  const R = results || {};
  let html = `<h3>Composite analyses</h3><p class="sub">The same measured values, regrouped into the classical analyses so each one can be read as its author intended. Each row still comes from the same computation engine and is displayed with a method note.</p>`;

  /* Steiner */
  let n = '';
  if(v15Val('ANB')!==null){
    const anb = R.ANB;
    n = `Steiner's compromise: for an ANB of ${anb.toFixed(1)}°, the acceptable incisor positions are approximately U1-NA ${(4 + Math.max(0,anb-2)*0.5).toFixed(1)} mm and L1-NB ${(4 + Math.max(0,anb-2)*0.5).toFixed(1)} mm, read together with the chin prominence (Pog-NB ${v15Val('PogNBmm')!==null?R.PogNBmm.toFixed(1)+' mm':'not available'}) as the Holdaway ratio.`;
  }
  html += v15Block('Steiner analysis','Steiner 1953',
    ['SNA','SNB','ANB','SNGoGn','OPSN','U1NAang','U1NAmm','L1NBang','L1NBmm','PogNBmm','Interincisal'], n);

  /* Downs */
  html += v15Block('Downs analysis','Downs 1948 — skeletal + denture pattern',
    ['FacialAngle','Convexity','ABPlane','FMA','YAxis','OPFH','Interincisal','IMPA','U1NAang'],
    'Downs read these as a polygon: the further a value sits from the centre of its band in the deviation column, the more that component contributes to the facial pattern. Retrognathic/prognathic reading comes from the facial angle and Y-axis together, never from the convexity alone.');

  /* Tweed */
  const fma=v15Val('FMA'), impa=v15Val('IMPA'), fmia=v15Val('FMIA');
  let tw = '';
  if(fma!==null && impa!==null && fmia!==null){
    const sum = fma+impa+fmia;
    tw = `Triangle closure: FMA ${fma.toFixed(1)}° + IMPA ${impa.toFixed(1)}° + FMIA ${fmia.toFixed(1)}° = <strong>${sum.toFixed(1)}°</strong> (geometrically 180°; a deviation over ~2° means one of Po, Or, Go, Me, L1i or L1a is mis-plotted). `;
    tw += fma>30 ? 'With a high FMA, Tweed\'s prescription is to keep FMIA near 65–70°, which caps how far the lower incisors may be proclined.'
        : fma<20 ? 'With a low FMA, an IMPA up to ~95–100° remains within Tweed\'s tolerance.'
        : 'A normal FMA lets IMPA sit near 90–95° with FMIA near 65°.';
  }
  html += v15Block('Tweed triangle','Tweed 1954', ['FMA','IMPA','FMIA'], tw);

  /* Wits + Björk */
  html += v15Block('Wits appraisal','Jacobson 1975', ['Wits','ANB'],
    'The Wits appraisal is independent of nasion and of cranial-base length, so where it disagrees with ANB the discrepancy is usually a rotated occlusal plane or an atypical cranial base, and the Wits value is the more reliable of the two.');
  html += v15Block('Björk analysis','Björk 1947 / 1969',
    ['NSAr','SArGo','ArGoMe','BjorkSum','NSBa','MLNL'],
    'The Björk sum (saddle + articular + gonial) is the single most robust rotation indicator here: above ~402° the mandible is rotating clockwise (vertical), below ~390° counter-clockwise (horizontal).');

  /* Jarabak */
  html += v15Block('Jarabak analysis','Jarabak & Fizzell 1972',
    ['NSAr','SArGo','ArGoMe','NGoAr','NGoMe','Jarabak','PFHmm','TAFHmm'],
    'The posterior/anterior face-height ratio is the growth-direction statement: under 62% is a vertical (clockwise) grower, over 65% a horizontal (counter-clockwise) grower with a strong closing rotation.');

  /* McNamara */
  html += v15Block('McNamara analysis','McNamara 1984',
    ['AtoNperp','PogToNperp','CoA','CoGn','MaxMandDiff','LAFHmm'],
    'McNamara is read against the effective lengths, not against angles: the maxillo-mandibular differential and the lower anterior face height together decide whether a Class II is maxillary excess, mandibular deficiency or vertical in origin.');

  /* Ricketts */
  html += v15Block('Ricketts analysis (subset)','Ricketts 1961',
    ['ULE','LLE','FacialAngle','Convexity','FMA','L1NBmm'],
    'The Ricketts facial axis (Ba-N to Pt-Gn) and the corpus axis are not computed here: they need the Pterygoid point (Pt) and Xi, which are not in this landmark set. Everything shown is measured, nothing is inferred to fill the gap.');

  /* Burstone / soft tissue */
  html += v15Block('Soft-tissue analysis','Burstone / Merrifield / Ricketts',
    ['Nasolabial','SoftConvexity','TotalConvexity','Labiomental','ZAngle','ULE','LLE'],
    'Read the E-plane values against the nasolabial angle: lips that are protrusive to the E-plane with an acute nasolabial angle respond well to retraction, whereas an already obtuse nasolabial angle warns that retraction will flatten the midface.');

  return html;
}

/* ---------- verbal inference report ---------- */
function v15Say(list, heading, sentences, from){
  const body = sentences.filter(Boolean).join(' ');
  if(!body) return;
  list.push(`<div class="v15-para"><h4 class="v15-h4">${heading}</h4><p>${body}</p>
    <p class="v15-from">Derived from: ${from.join(' · ')}</p></div>`);
}
function v15Narrative(){
  const R = results || {};
  const g = k => v15Val(k);
  const paras = [];
  const num = (k,d)=>{ const v=g(k); return v===null?null:v.toFixed(d===undefined?1:d); };

  /* 1 — skeletal sagittal */
  {
    const s=[], from=[];
    const anb=g('ANB'), wits=g('Wits'), sna=g('SNA'), snb=g('SNB');
    if(anb!==null){
      const cls = anb>4?'Class II':anb<0?'Class III':'Class I';
      s.push(`The skeletal bases are ${cls} (ANB ${num('ANB')}°).`); from.push('ANB');
      if(sna!==null && snb!==null){
        const m = sna>84?'a protrusive maxilla':sna<80?'a retrusive maxilla':'an orthognathic maxilla';
        const d = snb>82?'a prognathic mandible':snb<78?'a retrognathic mandible':'an orthognathic mandible';
        s.push(`The discrepancy is composed of ${m} (SNA ${num('SNA')}°) against ${d} (SNB ${num('SNB')}°).`);
        from.push('SNA','SNB');
        if(sna>84 && snb<78) s.push('Both jaws contribute, so a single-jaw correction will not resolve the whole discrepancy.');
      }
      if(wits!==null){
        from.push('Wits');
        const witsCls = wits>2?'Class II':wits< -2?'Class III':'Class I';
        s.push(`The Wits appraisal reads ${num('Wits')} mm (${witsCls}).`);
        if((anb>4&&wits<=2)||(anb<0&&wits>=-2)||(anb>=0&&anb<=4&&Math.abs(wits)>2))
          s.push('ANB and Wits disagree; because Wits is free of nasion and of cranial-base length, the occlusal-plane-based reading should carry more weight, and a rotated occlusal plane or an unusual cranial base should be suspected.');
      }
      if(g('AtoNperp')!==null){ s.push(`Against McNamara's nasion perpendicular, A point lies ${num('AtoNperp')} mm and pogonion ${num('PogToNperp')!==null?num('PogToNperp')+' mm':'— (not available)'}.`); from.push('A-Nperp','Pog-Nperp'); }
      if(g('MaxMandDiff')!==null){ s.push(`The effective maxillo-mandibular differential is ${num('MaxMandDiff')} mm against a norm of 25 ± 3 mm.`); from.push('Co-A','Co-Gn'); }
    }
    v15Say(paras,'Skeletal sagittal relationship', s, from.length?from:['—']);
  }

  /* 2 — vertical and growth */
  {
    const s=[], from=[];
    const fma=g('FMA'), sngogn=g('SNGoGn'), bj=g('BjorkSum'), jb=g('Jarabak'), lafh=g('LAFHpct');
    if(fma!==null||sngogn!==null){
      const hi=(fma!==null&&fma>30)||(sngogn!==null&&sngogn>37);
      const lo=(fma!==null&&fma<20)||(sngogn!==null&&sngogn<27);
      s.push(`The vertical pattern is ${hi?'hyperdivergent':lo?'hypodivergent':'normodivergent'}${fma!==null?` (FMA ${num('FMA')}°`:''}${sngogn!==null?`${fma!==null?', ':' ('}SN-GoGn ${num('SNGoGn')}°`:''}${(fma!==null||sngogn!==null)?')':''}.`);
      if(fma!==null) from.push('FMA'); if(sngogn!==null) from.push('SN-GoGn');
      if(bj!==null){ s.push(`The Björk sum of ${num('BjorkSum')}° indicates ${bj>402?'a clockwise (opening) rotation':bj<390?'a counter-clockwise (closing) rotation':'a neutral rotational tendency'}.`); from.push('Björk sum'); }
      if(jb!==null){ s.push(`The Jarabak posterior-to-anterior face-height ratio is ${num('Jarabak')}%, which is ${jb<62?'a vertical growth direction':jb>65?'a horizontal growth direction':'a balanced growth direction'}.`); from.push('Jarabak ratio'); }
      if(lafh!==null){ s.push(`The lower anterior face height occupies ${num('LAFHpct')}% of total anterior face height.`); from.push('LAFH %'); }
      s.push(hi?'Clinically this predicts a reduced overbite, poor anchorage for extrusive mechanics and a profile that worsens with any bite opening.'
             :lo?'Clinically this predicts a deep bite, strong elevator musculature and resistance to bite opening; molar extrusion is comparatively favourable.'
             :'Vertical mechanics carry no special penalty in this pattern.');
    }
    v15Say(paras,'Vertical pattern and growth direction', s, from.length?from:['—']);
  }

  /* 3 — dentoalveolar */
  {
    const s=[], from=[];
    const u=g('U1SN'), impa=g('IMPA'), ii=g('Interincisal'), anb=g('ANB');
    if(u!==null){ s.push(`The upper incisors are ${u>109?'proclined':u<97?'retroclined':'normally inclined'} (U1-SN ${num('U1SN')}°${g('U1NAmm')!==null?`, U1 to N-A ${num('U1NAmm')} mm`:''}).`); from.push('U1-SN'); }
    if(impa!==null){ s.push(`The lower incisors are ${impa>100?'proclined':impa<86?'retroclined':'normally inclined'} (IMPA ${num('IMPA')}°${g('L1NBmm')!==null?`, L1 to N-B ${num('L1NBmm')} mm`:''}).`); from.push('IMPA'); }
    if(ii!==null){ s.push(`The interincisal angle is ${num('Interincisal')}°, ${ii<122?'consistent with bimaxillary proclination':ii>140?'consistent with upright or retroclined incisors and a deep-bite tendency':'within the normal range'}.`); from.push('Interincisal'); }
    if(anb!==null && impa!==null){
      if(anb>4 && impa>100) s.push('The lower incisors are already compensating for the Class II base, so there is little proclination left to spend and correction must come from the skeletal or molar relationship.');
      if(anb<0 && impa<86) s.push('The lower incisors are retroclined in compensation for the Class III base; decompensation will unmask the full skeletal discrepancy and increase the reverse overjet before it improves.');
      if(anb>4 && impa<86) s.push('The Class II base is uncompensated dentally, which leaves room for lower-incisor proclination if the periodontium and the FMIA allow it.');
    }
    if(g('Overjet')!==null||g('Overbite')!==null){
      const ob=g('Overbite');
      s.push(`Incisor relationship: overjet ${num('Overjet')!==null?num('Overjet')+' mm':'not available'}, overbite ${num('Overbite')!==null?num('Overbite')+' mm':'not available'}${ob!==null?` (${ob<0?'anterior open bite':ob>4.5?'deep bite':'normal depth'})`:''}.`);
      from.push('Overjet','Overbite');
    }
    v15Say(paras,'Dentoalveolar compensation', s, from.length?from:['—']);
  }

  /* 4 — soft tissue */
  {
    const s=[], from=[];
    const ule=g('ULE'), lle=g('LLE'), nla=g('Nasolabial'), sc=g('SoftConvexity'), z=g('ZAngle');
    if(sc!==null){ s.push(`The soft-tissue profile is ${sc>16?'convex':sc<8?'flat or concave':'balanced'} (G-Sn-Pog' ${num('SoftConvexity')}°).`); from.push('Soft convexity'); }
    if(ule!==null&&lle!==null){
      s.push(`Relative to Ricketts' aesthetic plane the upper lip lies ${num('ULE')} mm and the lower lip ${num('LLE')} mm.`);
      from.push('UL-E','LL-E');
      if(ule>-2||lle>0) s.push('The lips are procumbent, so retraction mechanics or extraction would be expected to improve the profile.');
      else if(ule<-6&&lle<-4) s.push('The lips are already retrusive; any further retraction risks a flat profile, an obtuse nasolabial angle and an ageing appearance.');
      else s.push('Lip position sits in the aesthetic range, which argues for maintaining incisor position.');
    }
    if(nla!==null){ s.push(`The nasolabial angle is ${num('Nasolabial')}°${nla>110?', already obtuse, which is a specific contraindication to further upper-incisor retraction':nla<94?', acute, which tolerates upper-incisor retraction well':''}.`); from.push('Nasolabial'); }
    if(z!==null){ s.push(`The Merrifield Z-angle is ${num('ZAngle')}°.`); from.push('Z-angle'); }
    v15Say(paras,'Soft-tissue profile and lip posture', s, from.length?from:['—']);
  }

  /* 5 — internal consistency */
  {
    const s=[], from=[];
    const fma=g('FMA'), impa=g('IMPA'), fmia=g('FMIA');
    if(fma!==null&&impa!==null&&fmia!==null){
      const sum=fma+impa+fmia;
      if(Math.abs(sum-180)>2){ s.push(`The Tweed triangle sums to ${sum.toFixed(1)}° instead of 180°, so at least one of Po, Or, Go, Me, L1i or L1a is mis-plotted by a clinically meaningful amount — re-check those points before accepting the dental values.`); from.push('FMA+IMPA+FMIA'); }
      else s.push(`The Tweed triangle closes at ${sum.toFixed(1)}°, so the Frankfort, mandibular plane and lower incisor axis are internally consistent.`), from.push('FMA+IMPA+FMIA');
    }
    const anb=g('ANB'), wits=g('Wits');
    if(anb!==null&&wits!==null&&(((anb>4)!==(wits>2))||((anb<0)!==(wits<-2)))){
      s.push('ANB and the Wits appraisal classify this case differently; the report states both rather than choosing silently.'); from.push('ANB','Wits');
    }
    const sngogn=g('SNGoGn'), fma2=g('FMA');
    if(sngogn!==null&&fma2!==null&&Math.abs((sngogn-32)-(fma2-25))>8){
      s.push('SN-GoGn and FMA disagree about divergence, which usually means an atypical cranial base inclination rather than a true vertical difference — prefer FMA where the Frankfort plane is confidently located.');
      from.push('SN-GoGn','FMA');
    }
    if(scaleMM===null){ s.push('The film is not calibrated, so every millimetre parameter is suppressed rather than reported in pixels.'); from.push('Calibration state'); }
    const recMissing = Object.keys(V15_RECOMMENDED).filter(k=>!pts[k]);
    if(recMissing.length){ s.push(`${recMissing.join(', ')} ${recMissing.length>1?'are':'is'} not placed, so ${recMissing.map(k=>V15_RECOMMENDED[k].join(', ')).join(' / ')} could not be produced.`); from.push('Landmark completeness'); }
    v15Say(paras,'Internal consistency and data quality', s, from.length?from:['—']);
  }

  /* 6 — treatment implications */
  {
    const s=[], from=[];
    const anb=g('ANB'), fma=g('FMA'), impa=g('IMPA'), ule=g('ULE'), ob=g('Overbite'), ii=g('Interincisal');
    if(anb!==null){
      from.push('ANB');
      if(anb>4) s.push('A Class II base with this pattern is treated either by mandibular growth modification in a growing patient, by distalisation and Class II mechanics, or by upper-arch extraction with anchorage planning; the vertical pattern decides which is safe.');
      else if(anb<0) s.push('A Class III base is camouflage-treatable only while the discrepancy and the incisor decompensation stay small; beyond that an orthognathic assessment is indicated.');
      else s.push('The skeletal base is Class I, so the correction is essentially dentoalveolar and the profile should be protected rather than changed.');
    }
    if(fma!==null){
      from.push('FMA');
      if(fma>30) s.push('The hyperdivergent pattern argues for vertical control — no molar extrusion, consider temporary anchorage for intrusion, and expect the chin to rotate backwards if the bite is opened.');
      else if(fma<20) s.push('The hypodivergent pattern favours bite opening by molar extrusion and tolerates Class II elastics better, at the cost of a lengthening lower face.');
    }
    if(ule!==null&&ule>-2) s.push('Because the lips are procumbent, incisor retraction is aesthetically as well as occlusally justified.');
    if(ule!==null&&ule<-6) s.push('Because the lips are retrusive, an extraction plan should be tested against the profile before it is committed to.');
    if(ob!==null&&ob<0) s.push('The open bite requires the vertical cause to be identified first — dental extrusion of the incisors, molar over-eruption, or a true skeletal divergence — because the mechanics differ completely.');
    if(ob!==null&&ob>4.5&&ii!==null&&ii>140) s.push('The deep bite is associated with upright incisors, so proclination and levelling will contribute to bite opening.');
    s.push('Run the VTO module to test these implications quantitatively: the same engine recomputes every parameter above on the simulated landmark set.');
    v15Say(paras,'Treatment implications', s, from.length?from:['—']);
  }

  return `<h3>Verbal inference report</h3>
    <p class="sub">Generated deterministically from the measured values on this device — no external service, no model. Each paragraph lists the parameters it was derived from so the reasoning can be audited, and the text is editable before printing.</p>
    <div class="v15-narr" id="v15Narrative" contenteditable="true" spellcheck="false">${paras.join('')}</div>
    <p class="sub">Edits made here are included in the printed report and in the exported HTML.</p>`;
}

/* ---------- wrap the report ---------- */
const _v15_buildReport = buildReportHTML;
buildReportHTML = function(){
  let html = '';
  html += v15Availability();
  html += _v15_buildReport.apply(this, arguments);
  html += v15Composites();
  html += v15Narrative();
  V15.reportHooks.forEach(fn=>{ try{ html += fn(results) || ''; }catch(e){ console.warn('report hook failed', e); } });
  return html;
};
const _v15_doCompute = doCompute;
doCompute = function(){ const r=_v15_doCompute.apply(this, arguments); v15ClearStale(); return r; };

/* stale-report banner */
(function(){
  const panel = document.getElementById('panel-rp');
  if(!panel) return;
  const b = document.createElement('button');
  b.type='button'; b.id='v15Stale'; b.className='v15-stale';
  b.innerHTML='<span>⟳</span><span>Landmarks or calibration changed since this report was computed — recompute to refresh it.</span>';
  b.addEventListener('click', ()=>{ doCompute(); });
  panel.insertBefore(b, panel.firstChild);
})();
document.addEventListener('ceph:calibration', v15MarkStale);


/* ==========================================================================
   v15 — FACIAL PHOTOGRAPH SUPERIMPOSITION, ANALYSIS AND MORPHING
   Runs inside the application closure: shares svg, pts, scaleMM, base,
   toSvg(), softPts and V15.lastSim with the tracing/VTO engine.
   ========================================================================== */
const PH = {
  img:null, natW:0, natH:0, src:null,
  tx:0, ty:0, s:1, rot:0,            /* photo-local -> ceph transform */
  fitKeys:['Sn',"Pog'"], fitLocal:{}, rms:null,
  accepted:false, mode:null, activeLM:null,
  lm:{},                              /* photo landmarks in photo-local px */
  morph:true, morphAmt:1, sigma:0.14,
  opacity:0.62, dirty:false
};
V15.photo = PH;

const PH_SHARED = ['G','Sto','Pn','Cm','Sn','UL','LL','Si',"Pog'","Me'",'C'].filter(k=>LMBY[k]);
const PH_OWN = [
  {k:"N'", n:'Soft nasion',          d:'Deepest point of the nasal root (soft-tissue nasion).'},
  {k:'Tr',  n:'Trichion',            d:'Hairline in the midline. Upper limit of the facial thirds.'},
  {k:'Ex',  n:'Exocanthion',         d:'Lateral corner of the palpebral fissure.'},
  {k:'En',  n:'Endocanthion',        d:'Medial corner of the palpebral fissure.'},
  {k:"Or'", n:'Soft orbitale',       d:'Lowest point of the infraorbital soft-tissue margin.'},
  {k:'Al',  n:'Alare',               d:'Most lateral point on the nasal ala (nostril rim).'},
  {k:'Ac',  n:'Alar crest',          d:'Junction of the alar base with the cheek.'},
  {k:'Ch',  n:'Cheilion',            d:'Lateral commissure of the lips.'},
  {k:'Zy',  n:'Soft zygion',         d:'Most prominent point of the cheek / zygomatic contour.'},
  {k:"Go'", n:'Soft gonion',         d:'Most posterior-inferior point of the soft mandibular angle.'},
  {k:"Gn'", n:'Soft gnathion',       d:'Lowest anterior point of the soft chin.'},
  {k:'T',   n:'Tragion',             d:'Notch above the tragus of the ear.'},
  {k:'Sa',  n:'Superaurale',         d:'Highest point of the free margin of the auricle.'},
  {k:'Sba', n:'Subaurale',           d:'Lowest point of the free margin of the ear lobe.'}
];
const PH_OWN_BY = {}; PH_OWN.forEach(p=>PH_OWN_BY[p.k]=p);

/* ---------- transform helpers ---------- */
function phCos(){ return Math.cos(PH.rot); }
function phSin(){ return Math.sin(PH.rot); }
function L2C(u,v){ const c=phCos(), s=phSin(); return {x: PH.tx + PH.s*(c*u - s*v), y: PH.ty + PH.s*(s*u + c*v)}; }
function C2L(x,y){ const c=phCos(), s=phSin(), dx=(x-PH.tx)/PH.s, dy=(y-PH.ty)/PH.s;
  return {u: c*dx + s*dy, v: -s*dx + c*dy}; }
function phMM(px){ return scaleMM===null ? null : px*scaleMM; }         /* ceph px -> mm */
function phPxPerMM(){ return scaleMM===null ? null : 1/scaleMM; }

/* ---------- svg layers ---------- */
const photoLayer = el('g',{id:'photoLayer'});
const photoImgEl = el('image',{id:'photoImg', x:0, y:0, preserveAspectRatio:'none'});
const photoPtLayer = el('g',{id:'photoPtLayer'});
photoLayer.appendChild(photoImgEl); photoLayer.appendChild(photoPtLayer);
$('imageLayer').after(photoLayer);
photoLayer.style.display='none';

/* ---------- styles ---------- */
const phStyle = document.createElement('style');
phStyle.textContent = `
#photoLayer{pointer-events:none}
#photoPtLayer circle{stroke:#0b1220;stroke-width:.9}
#photoPtLayer text{font:600 9px system-ui;fill:#ffe08a;paint-order:stroke;stroke:#0b1220;stroke-width:2.4}
.v15-photopanel{position:fixed;top:0;right:0;width:378px;max-width:96vw;height:100%;z-index:70;
  background:#131a26;color:#e6edf7;border-left:1px solid rgba(255,255,255,.12);
  box-shadow:-18px 0 46px rgba(0,0,0,.5);display:flex;flex-direction:column;transform:translateX(102%);
  transition:transform .22s ease;font-size:.82rem}
.v15-photopanel.open{transform:none}
.v15-photopanel header{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid rgba(255,255,255,.1)}
.v15-photopanel header h3{margin:0;font-size:.92rem;flex:1}
.v15-photopanel .body{overflow:auto;padding:12px 14px 40px;flex:1}
.v15-photopanel *{color:inherit}
.v15-photopanel input[type=file]{color:#e6edf7}
.v15-photopanel .v15-tbl td,.v15-photopanel .v15-tbl th{color:#e6edf7}
.v15-sec{border:1px solid rgba(255,255,255,.1);border-radius:10px;padding:10px;margin-bottom:10px;background:rgba(255,255,255,.03)}
.v15-sec h4{margin:0 0 6px;font-size:.78rem;letter-spacing:.04em;text-transform:uppercase;opacity:.75}
.v15-sec p.hint{margin:4px 0 0;font-size:.72rem;opacity:.65;line-height:1.45}
.v15-row{display:flex;align-items:center;gap:8px;margin:6px 0}
.v15-row label{flex:0 0 92px;font-size:.74rem;opacity:.8}
.v15-row input[type=range]{flex:1}
.v15-row output{flex:0 0 58px;text-align:right;font-variant-numeric:tabular-nums;font-size:.74rem}
.v15-btn{border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);color:inherit;
  border-radius:8px;padding:6px 10px;font-size:.76rem;cursor:pointer}
.v15-btn:hover{background:rgba(255,255,255,.12)}
.v15-btn.pri{background:#2f6fd0;border-color:#2f6fd0;color:#fff}
.v15-btn.on{background:#1f7a4d;border-color:#1f7a4d;color:#fff}
.v15-btn.warn{background:#8a4b12;border-color:#8a4b12;color:#fff}
.v15-chips{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px}
.v15-chip{border:1px solid rgba(255,255,255,.16);border-radius:999px;padding:3px 8px;font-size:.71rem;cursor:pointer;background:rgba(255,255,255,.04)}
.v15-chip.set{background:rgba(47,160,110,.22);border-color:#2fa06e}
.v15-chip.arm{background:#2f6fd0;border-color:#2f6fd0;color:#fff}
.v15-chip.shared{border-style:dashed}
.v15-state{font-size:.72rem;opacity:.8;margin-top:6px;line-height:1.5}
.v15-tbl{width:100%;border-collapse:collapse;font-size:.72rem;margin-top:6px}
.v15-tbl th,.v15-tbl td{text-align:left;padding:3px 4px;border-bottom:1px solid rgba(255,255,255,.08)}
.v15-tbl td.n{text-align:right;font-variant-numeric:tabular-nums}
.v15-off{opacity:.55}
.v15-warnbox{border:1px solid #8a4b12;background:rgba(138,75,18,.18);border-radius:8px;padding:8px;font-size:.73rem;margin-bottom:10px}
.v15-stale{display:none;width:100%;text-align:left;gap:8px;align-items:center;margin-bottom:10px;
  border:1px solid #8a4b12;background:rgba(138,75,18,.2);color:inherit;border-radius:8px;padding:8px 10px;cursor:pointer;font-size:.8rem}
.v15-stale.show{display:flex}
.v15-avail{margin:6px 0 10px}
.v15-availbar{height:8px;border-radius:999px;background:rgba(127,127,127,.25);overflow:hidden}
.v15-availbar i{display:block;height:100%;background:#2fa06e}
.v15-why{opacity:.7;font-style:italic}
.v15-h4{margin:16px 0 4px;font-size:.95rem}
.v15-narr{border:1px solid rgba(127,127,127,.3);border-radius:10px;padding:12px 14px}
.v15-para{margin-bottom:10px}
.v15-from{font-size:.72rem;opacity:.65;margin:2px 0 0}
@media print{.v15-photopanel,.v15-stale{display:none!important}}
`;
document.head.appendChild(phStyle);

/* ---------- panel ---------- */
const phPanel = document.createElement('aside');
phPanel.className = 'v15-photopanel';
phPanel.innerHTML = `
  <header><h3>Facial photograph</h3><button class="v15-btn" id="phClose" type="button">Close</button></header>
  <div class="body">
    <div class="v15-sec">
      <h4>1 · Import</h4>
      <input type="file" id="phFile" accept="image/*" style="font-size:.74rem;width:100%">
      <p class="hint">Use a right-facing (or left-facing) lateral photograph in natural head position, taken at the same side as the cephalogram. The photograph is never resampled: it is placed over the film by a similarity transform, so no anatomy is distorted during fitting.</p>
      <div class="v15-state" id="phImgState">No photograph loaded.</div>
    </div>

    <div class="v15-sec">
      <h4>2 · Fit to the tracing</h4>
      <p class="hint">Pick two or three soft-tissue landmarks that are already placed on the cephalogram, then click the same anatomy on the photograph. The transform (rotation, uniform scale, translation) is solved exactly for two anchors and by least squares for three or more.</p>
      <div class="v15-chips" id="phFitChips"></div>
      <div class="v15-row"><button class="v15-btn pri" id="phSolve" type="button">Solve fit</button>
        <button class="v15-btn" id="phClearFit" type="button">Clear anchors</button></div>
      <div class="v15-state" id="phFitState">No fit yet.</div>
    </div>

    <div class="v15-sec">
      <h4>3 · Nudge, rotate, zoom</h4>
      <p class="hint">Dragging the photograph moves it. Rotation and scale act about the pin — the first fit anchor, or the image centre when no anchor is set.</p>
      <div class="v15-row"><label>Rotate</label><input type="range" id="phRot" min="-30" max="30" step="0.1" value="0"><output id="phRotO">0.0°</output></div>
      <div class="v15-row"><label>Scale</label><input type="range" id="phScale" min="-40" max="40" step="0.2" value="0"><output id="phScaleO">100%</output></div>
      <div class="v15-row">
        <button class="v15-btn" id="phDrag" type="button">Drag photo</button>
        <button class="v15-btn" id="phReset" type="button">Reset nudge</button>
      </div>
    </div>

    <div class="v15-sec">
      <h4>4 · Visibility</h4>
      <div class="v15-row"><label>Photograph</label><input type="range" id="phOpPhoto" min="0" max="100" value="62"><output id="phOpPhotoO">62%</output></div>
      <div class="v15-row"><label>Radiograph</label><input type="range" id="phOpFilm" min="0" max="100" value="100"><output id="phOpFilmO">100%</output></div>
      <div class="v15-row"><label>Tracing</label><input type="range" id="phOpTrace" min="0" max="100" value="100"><output id="phOpTraceO">100%</output></div>
      <div class="v15-row"><label>VTO</label><input type="range" id="phOpVto" min="0" max="100" value="100"><output id="phOpVtoO">100%</output></div>
    </div>

    <div class="v15-sec">
      <h4>5 · Accept &amp; calibrate</h4>
      <div class="v15-row"><button class="v15-btn pri" id="phAccept" type="button">Accept fit</button>
        <button class="v15-btn" id="phReadjust" type="button" disabled>Re-adjust</button></div>
      <div class="v15-state" id="phCalState">Not accepted.</div>
    </div>

    <div class="v15-sec">
      <h4>6 · Photographic landmarks</h4>
      <p class="hint">Shared soft-tissue points are taken straight from the cephalometric tracing (dashed chips) — plot them again only if the photograph disagrees with the film. Photograph-only points are plotted here.</p>
      <div class="v15-chips" id="phLmChips"></div>
      <div class="v15-row"><label style="display:flex;align-items:center;gap:7px;font-weight:600">
        <input type="checkbox" id="phAutoAdv" checked style="width:auto"> Auto-advance to the next point</label></div>
      <div class="v15-row"><button class="v15-btn" id="phAutoShared" type="button">Adopt shared points from tracing</button></div>
      <div class="v15-row"><button class="v15-btn" id="phClearLm" type="button">Clear photograph points</button></div>
      <div class="v15-state" id="phLmState"></div>
    </div>

    <div class="v15-sec">
      <h4>7 · Photographic analysis</h4>
      <div id="phAnalysis"><p class="hint">Accept a fit and plot the points to compute the analysis.</p></div>
    </div>

    <div class="v15-sec">
      <h4>8 · Photographic morphing</h4>
      <p class="hint">The photograph is warped by the same displacement field that moves the soft-tissue silhouette in the VTO, so the predicted profile and the predicted face stay in agreement.</p>
      <div class="v15-row"><button class="v15-btn on" id="phMorph" type="button">Morphing on</button>
        <button class="v15-btn" id="phRewarp" type="button">Recompute</button></div>
      <div class="v15-row"><label>Amount</label><input type="range" id="phMorphAmt" min="0" max="100" value="100"><output id="phMorphAmtO">100%</output></div>
      <div class="v15-row"><label>Falloff</label><input type="range" id="phSigma" min="5" max="40" value="14"><output id="phSigmaO">0.14</output></div>
      <div class="v15-state" id="phMorphState">Run a VTO simulation to drive the morph.</div>
    </div>
  </div>`;
document.body.appendChild(phPanel);

/* layer-bar entry points */
(function(){
  const bar = $('layerBar');
  if(!bar) return;
  const t = document.createElement('button');
  t.type='button'; t.textContent='Photo'; t.id='phToggleLayer'; t.setAttribute('aria-pressed','false');
  t.addEventListener('click', ()=>{
    const on = photoLayer.style.display==='none';
    photoLayer.style.display = on?'':'none';
    t.setAttribute('aria-pressed', String(on));
  });
  const o = document.createElement('button');
  o.type='button'; o.textContent='Photo module…'; o.id='phOpen';
  o.addEventListener('click', ()=>phPanel.classList.add('open'));
  bar.appendChild(t); bar.appendChild(o);
})();
$('phClose').addEventListener('click', ()=>phPanel.classList.remove('open'));

/* ---------- import ---------- */
$('phFile').addEventListener('change', e=>{
  const f = e.target.files && e.target.files[0];
  if(!f) return;
  const fr = new FileReader();
  fr.onload = () => {
    const im = new Image();
    im.onload = () => {
      PH.img = im; PH.src = fr.result; PH.natW = im.naturalWidth; PH.natH = im.naturalHeight;
      PH.lm = {}; PH.fitLocal = {}; PH.accepted = false; PH.rms = null;
      /* initial placement: fit the photo height to the film height, centred */
      PH.s = (base.h*0.92)/PH.natH; PH.rot = 0;
      PH.tx = base.w/2 - PH.s*PH.natW/2; PH.ty = base.h*0.04;
      photoImgEl.setAttribute('width', PH.natW); photoImgEl.setAttribute('height', PH.natH);
      photoImgEl.setAttributeNS('http://www.w3.org/1999/xlink','href', PH.src);
      photoImgEl.setAttribute('href', PH.src);
      photoLayer.style.display='';
      const t=$('phToggleLayer'); if(t) t.setAttribute('aria-pressed','true');
      $('phImgState').textContent = `Loaded ${PH.natW} × ${PH.natH} px. Now set the fit anchors.`;
      phApply(); phRenderChips(); phRenderPts(); phUpdateAnalysis();
    };
    im.src = fr.result;
  };
  fr.readAsDataURL(f);
});

/* ---------- transform application ---------- */
function phApply(){
  photoLayer.setAttribute('transform', `translate(${PH.tx} ${PH.ty}) rotate(${PH.rot*180/Math.PI}) scale(${PH.s})`);
  photoImgEl.setAttribute('opacity', PH.opacity);
  phRenderPts();
}
function phPin(){
  const k0 = PH.fitKeys[0];
  if(k0 && PH.fitLocal[k0]) return PH.fitLocal[k0];
  return {u:PH.natW/2, v:PH.natH/2};
}
function phSetRotScale(rot, s){
  const pin = phPin();
  const before = L2C(pin.u, pin.v);
  PH.rot = rot; PH.s = s;
  const after = L2C(pin.u, pin.v);
  PH.tx += before.x-after.x; PH.ty += before.y-after.y;
  phApply(); phUpdateAnalysis(); phQueueWarp();
}
let phRot0 = 0, phScale0 = 1;
$('phRot').addEventListener('input', e=>{
  const d = (+e.target.value)*Math.PI/180;
  $('phRotO').textContent = (+e.target.value).toFixed(1)+'°';
  phSetRotScale(phRot0 + d, PH.s);
});
$('phScale').addEventListener('input', e=>{
  const f = 1 + (+e.target.value)/100;
  $('phScaleO').textContent = Math.round(f*100)+'%';
  phSetRotScale(PH.rot, phScale0*f);
});
$('phReset').addEventListener('click', ()=>{
  $('phRot').value=0; $('phRotO').textContent='0.0°';
  $('phScale').value=0; $('phScaleO').textContent='100%';
  phRot0 = PH.rot; phScale0 = PH.s;
});
function phRebase(){ phRot0=PH.rot; phScale0=PH.s; $('phRot').value=0; $('phScale').value=0;
  $('phRotO').textContent='0.0°'; $('phScaleO').textContent='100%'; }

/* opacity sliders */
function phBindOpacity(id, out, apply){
  const s=$(id), o=$(out);
  s.addEventListener('input', ()=>{ o.textContent = s.value+'%'; apply(+s.value/100); });
}
phBindOpacity('phOpPhoto','phOpPhotoO', v=>{ PH.opacity=v; photoImgEl.setAttribute('opacity', v); });
phBindOpacity('phOpFilm','phOpFilmO', v=>{ const l=$('imageLayer'); if(l) l.setAttribute('opacity', v); });
phBindOpacity('phOpTrace','phOpTraceO', v=>{ const l=$('traceLayer'); if(l) l.setAttribute('opacity', v); });
phBindOpacity('phOpVto','phOpVtoO', v=>{ const l=$('vtoLayer'); if(l) l.setAttribute('opacity', v); });

/* ---------- anchors / fit ---------- */
function phRenderChips(){
  const fc = $('phFitChips');
  fc.innerHTML = '';
  PH_SHARED.forEach(k=>{
    const b = document.createElement('button');
    b.type='button'; b.className='v15-chip'+(PH.fitLocal[k]?' set':'')+(PH.mode==='fit:'+k?' arm':'');
    const placed = !!pts[k];
    b.textContent = k + (placed?'':' (not on film)');
    b.disabled = !placed;
    if(!placed) b.classList.add('v15-off');
    b.title = placed ? 'Click, then click the same point on the photograph' : 'Place this landmark on the cephalogram first';
    b.addEventListener('click', ()=>{ PH.mode = 'fit:'+k; phRenderChips(); phState(`Click ${k} on the photograph.`); });
    fc.appendChild(b);
  });
  const lc = $('phLmChips');
  lc.innerHTML='';
  PH_SHARED.forEach(k=>{
    const b=document.createElement('button');
    b.type='button'; b.className='v15-chip shared'+(PH.lm[k]?' set':'')+(PH.mode==='lm:'+k?' arm':'');
    b.textContent=k; b.title=(LMBY[k]?LMBY[k].n:k)+' — shared with the cephalometric tracing';
    b.addEventListener('click', ()=>{ PH.mode='lm:'+k; phRenderChips(); phState(`Click ${k} on the photograph.`); });
    lc.appendChild(b);
  });
  PH_OWN.forEach(p=>{
    const b=document.createElement('button');
    b.type='button'; b.className='v15-chip'+(PH.lm[p.k]?' set':'')+(PH.mode==='lm:'+p.k?' arm':'');
    b.textContent=p.k; b.title=p.n+' — '+p.d;
    b.addEventListener('click', ()=>{ PH.mode='lm:'+p.k; phRenderChips(); phState(`Click ${p.n} (${p.k}) on the photograph.`); });
    lc.appendChild(b);
  });
  const done = Object.keys(PH.lm).length;
  $('phLmState').textContent = `${done} photograph point${done===1?'':'s'} plotted. They are stored in photograph coordinates, so they follow the picture through any later nudge, rotation or scaling.`;
}
function phState(msg){ $('phFitState').textContent = msg; }

/* --------------------------------------------------------------------------
   Auto-advance.
   The cephalometric module advances to the next unplaced landmark after every
   click; the photograph module used to disarm itself instead, forcing a chip
   click between every point. The ordered sequence below mirrors the chip
   layout so the two modules feel identical. */
function phSequence(){
  const seq = [];
  PH_SHARED.forEach(k=>{ if(pts[k]) seq.push('fit:'+k); });
  PH_SHARED.forEach(k=>seq.push('lm:'+k));
  PH_OWN.forEach(p=>seq.push('lm:'+p.k));
  return seq;
}
function phIsPlaced(tok){
  const key = tok.slice(tok.indexOf(':')+1);
  return tok.startsWith('fit:') ? !!PH.fitLocal[key] : !!PH.lm[key];
}
function phLabelOf(tok){
  const key = tok.slice(tok.indexOf(':')+1);
  if(tok.startsWith('fit:')) return `anchor ${key}`;
  const d = PH_OWN_BY[key] || LMBY[key];
  return d ? `${d.n} (${key})` : key;
}
/* Advance within the group that was just used, then stop rather than jumping
   from anchors into landmarks — those are two different tasks. */
function phAdvance(fromTok){
  if(!$('phAutoAdv') || !$('phAutoAdv').checked){ PH.mode=null; return; }
  const seq = phSequence();
  const grp = fromTok.startsWith('fit:') ? 'fit:' : 'lm:';
  const i = seq.indexOf(fromTok);
  for(let j=i+1;j<seq.length;j++){
    if(!seq[j].startsWith(grp)) break;
    if(!phIsPlaced(seq[j])){ PH.mode=seq[j]; phState(`Click ${phLabelOf(seq[j])} on the photograph.`); return; }
  }
  for(let j=0;j<i;j++){
    if(!seq[j].startsWith(grp)) continue;
    if(!phIsPlaced(seq[j])){ PH.mode=seq[j]; phState(`Click ${phLabelOf(seq[j])} on the photograph.`); return; }
  }
  PH.mode=null;
  phState(grp==='fit:' ? 'Every anchor is set.' : 'Every photograph landmark is plotted.');
}

$('phClearFit').addEventListener('click', ()=>{ PH.fitLocal={}; PH.rms=null; phRenderChips(); phRenderPts(); phState('Anchors cleared.'); });

function phSolveFit(){
  const keys = Object.keys(PH.fitLocal).filter(k=>pts[k]);
  if(keys.length<2){ phState('Set at least two anchors that are also placed on the cephalogram.'); return; }
  const p = keys.map(k=>PH.fitLocal[k]), q = keys.map(k=>pts[k]);
  const n = keys.length;
  const pm = p.reduce((a,b)=>({u:a.u+b.u/n, v:a.v+b.v/n}),{u:0,v:0});
  const qm = q.reduce((a,b)=>({x:a.x+b.x/n, y:a.y+b.y/n}),{x:0,y:0});
  let a=0,b=0,d=0;
  for(let i=0;i<n;i++){
    const pu=p[i].u-pm.u, pv=p[i].v-pm.v, qx=q[i].x-qm.x, qy=q[i].y-qm.y;
    a += pu*qx + pv*qy;
    b += pu*qy - pv*qx;
    d += pu*pu + pv*pv;
  }
  if(!(d>0)){ phState('The anchors coincide on the photograph — pick points that are far apart.'); return; }
  PH.rot = Math.atan2(b,a);
  PH.s = Math.sqrt(a*a+b*b)/d;
  PH.tx = qm.x - PH.s*(Math.cos(PH.rot)*pm.u - Math.sin(PH.rot)*pm.v);
  PH.ty = qm.y - PH.s*(Math.sin(PH.rot)*pm.u + Math.cos(PH.rot)*pm.v);
  let e=0; keys.forEach((k,i)=>{ const c=L2C(p[i].u,p[i].v); e += (c.x-q[i].x)**2 + (c.y-q[i].y)**2; });
  PH.rms = Math.sqrt(e/n);
  const rmsMM = phMM(PH.rms);
  phRebase(); phApply(); phRenderChips();
  phState(`Fitted on ${n} anchors (${keys.join(', ')}). Residual ${PH.rms.toFixed(2)} px${rmsMM!==null?` = ${rmsMM.toFixed(2)} mm`:''}. ` +
    (PH.rms>(phPxPerMM()||8)*2 ? 'That is a large residual — check that the anchors mark the same anatomy on both images, or that the photograph is in the same head position.' : 'That is an acceptable superimposition.'));
  phQueueWarp();
}
$('phSolve').addEventListener('click', phSolveFit);

/* ---------- accept / calibrate ---------- */
$('phAccept').addEventListener('click', ()=>{
  if(!PH.img){ $('phCalState').textContent='Load a photograph first.'; return; }
  PH.accepted = true; PH.dirty = false;
  $('phReadjust').disabled = false;
  const mmPerPhotoPx = scaleMM===null ? null : PH.s*scaleMM;
  $('phCalState').innerHTML = `Fit accepted.${
    mmPerPhotoPx!==null
      ? ` The photograph inherits the film calibration: <strong>${(1/mmPerPhotoPx).toFixed(2)} photograph px per mm</strong>, so photographic distances are reported in millimetres.`
      : ' The film is not calibrated, so photographic distances are reported as ratios and angles only.'}`;
  phAdoptShared(true);
  phUpdateAnalysis(); phQueueWarp();
});
$('phReadjust').addEventListener('click', ()=>{
  PH.accepted = false;
  $('phCalState').innerHTML = `Re-adjusting. The plotted points are stored in photograph coordinates, so they move with the picture and stay valid — <strong>re-plot only the points you judge to be wrong</strong>. Accept again when the superimposition is right.`;
  phUpdateAnalysis();
});

/* ---------- landmark plotting ---------- */
function phAdoptShared(onlyMissing){
  if(!PH.img) return;
  let n=0;
  PH_SHARED.forEach(k=>{
    if(!pts[k]) return;
    if(onlyMissing && PH.lm[k]) return;
    PH.lm[k] = C2L(pts[k].x, pts[k].y); n++;
  });
  phRenderChips(); phRenderPts(); phUpdateAnalysis();
  return n;
}
$('phAutoShared').addEventListener('click', ()=>{
  const n = phAdoptShared(false);
  $('phLmState').textContent = `${n} shared soft-tissue point${n===1?'':'s'} adopted from the cephalometric tracing at the current fit.`;
});
$('phClearLm').addEventListener('click', ()=>{ PH.lm={}; phRenderChips(); phRenderPts(); phUpdateAnalysis(); });

function phRenderPts(){
  photoPtLayer.innerHTML='';
  if(!PH.img) return;
  const r = 4/PH.s, fs = 11/PH.s;
  Object.keys(PH.fitLocal).forEach(k=>{
    const p = PH.fitLocal[k];
    const c = el('circle',{cx:p.u, cy:p.v, r:r*1.25, fill:'#4aa3ff', 'stroke-width':1.2/PH.s});
    photoPtLayer.appendChild(c);
  });
  Object.keys(PH.lm).forEach(k=>{
    const p = PH.lm[k];
    photoPtLayer.appendChild(el('circle',{cx:p.u, cy:p.v, r:r, fill: PH_OWN_BY[k]?'#ffd166':'#7ee2a8', 'stroke-width':1/PH.s}));
    const t = el('text',{x:p.u+r*1.6, y:p.v-r*0.6}); t.textContent=k;
    t.setAttribute('style',`font-size:${fs}px`);
    photoPtLayer.appendChild(t);
  });
}

/* ---------- pointer interception ---------- */
let phDragging = null;
$('phDrag').addEventListener('click', e=>{
  PH.mode = PH.mode==='move' ? null : 'move';
  e.target.classList.toggle('on', PH.mode==='move');
  phState(PH.mode==='move' ? 'Drag the photograph on the film to reposition it.' : 'Drag mode off.');
});
svg.addEventListener('pointerdown', e=>{
  if(!PH.img || !PH.mode) return;
  const c = toSvg(e);
  if(PH.mode==='move'){
    e.stopPropagation(); e.preventDefault();
    phDragging = {x:c.x-PH.tx, y:c.y-PH.ty};
    svg.setPointerCapture(e.pointerId);
    return;
  }
  if(PH.mode.startsWith('fit:') || PH.mode.startsWith('lm:')){
    e.stopPropagation(); e.preventDefault();
    const loc = C2L(c.x, c.y);
    const key = PH.mode.slice(PH.mode.indexOf(':')+1);
    if(PH.mode.startsWith('fit:')) PH.fitLocal[key] = loc; else PH.lm[key] = loc;
    if(PH.accepted) PH.dirty = true;
    const wasFit = PH.mode.startsWith('fit:');
    phAdvance(PH.mode);
    phRenderChips(); phRenderPts(); phUpdateAnalysis();
    if(wasFit && !PH.mode && Object.keys(PH.fitLocal).length>=2) phState('Anchors ready — press “Solve fit”.');
  }
}, true);
svg.addEventListener('pointermove', e=>{
  if(!phDragging) return;
  e.stopPropagation(); e.preventDefault();
  const c = toSvg(e);
  PH.tx = c.x-phDragging.x; PH.ty = c.y-phDragging.y;
  phApply();
}, true);
svg.addEventListener('pointerup', e=>{
  if(!phDragging) return;
  phDragging = null; phRebase(); phUpdateAnalysis(); phQueueWarp();
}, true);

/* ---------- photographic analysis ---------- */
function phC(k){ const p=PH.lm[k]; return p ? L2C(p.u,p.v) : null; }
function phDist(a,b){ return Math.hypot(a.x-b.x, a.y-b.y); }
function phAng3(a,b,c){
  const v1={x:a.x-b.x,y:a.y-b.y}, v2={x:c.x-b.x,y:c.y-b.y};
  const d=(v1.x*v2.x+v1.y*v2.y)/(Math.hypot(v1.x,v1.y)*Math.hypot(v2.x,v2.y));
  return Math.acos(Math.max(-1,Math.min(1,d)))*180/Math.PI;
}
function phAngLines(a,b,c,d){
  const t1=Math.atan2(b.y-a.y,b.x-a.x), t2=Math.atan2(d.y-c.y,d.x-c.x);
  let dd=Math.abs((t1-t2)*180/Math.PI)%180; return dd>90?180-dd:dd;
}
const PH_NORMS = [
  {k:'thirdU', n:'Upper facial third (Tr–G)',   u:'%',  lo:30, hi:36, need:['Tr','G',"Me'","Gn'"]},
  {k:'thirdM', n:'Middle facial third (G–Sn)',  u:'%',  lo:30, hi:36},
  {k:'thirdL', n:'Lower facial third (Sn–Me′)', u:'%',  lo:30, hi:36},
  {k:'ulRatio',n:'Upper lip / lower third',     u:'%',  lo:30, hi:36},
  {k:'llRatio',n:'Lower lip–chin / lower third',u:'%',  lo:64, hi:70},
  {k:'nasofacial', n:'Nasofacial angle',        u:'°',  lo:30, hi:40},
  {k:'nasomental', n:'Nasomental angle',        u:'°',  lo:120,hi:132},
  {k:'mentocervical', n:'Mentocervical angle',  u:'°',  lo:80, hi:95},
  {k:'lipChinThroat', n:'Lip–chin–throat angle',u:'°',  lo:85, hi:105},
  {k:'nasolabialP', n:'Nasolabial angle (photo)',u:'°', lo:94, hi:110},
  {k:'labiomentalP',n:'Labiomental angle (photo)',u:'°',lo:110,hi:130},
  {k:'convexityP',  n:'Facial convexity G–Sn–Pog′',u:'°',lo:8, hi:16},
  {k:'facialTilt',  n:'Facial plane to true vertical',u:'°',lo:1,hi:9},
  {k:'goodeRatio',  n:'Nasal projection (Goode)',u:'%', lo:55, hi:60},
  {k:'nasalHeight', n:'Nasal height N′–Sn',      u:'mm',lo:45, hi:60},
  {k:'canthalTilt', n:'Canthal tilt (En–Ex)',    u:'°', lo:2,  hi:8},
  {k:'earLength',   n:'Ear length Sa–Sba',       u:'mm',lo:55, hi:66},
  {k:'earFace',     n:'Ear length / nasal height',u:'%',lo:95, hi:110},
  {k:'throatLen',   n:'Throat length Pog′–C',    u:'mm',lo:35, hi:50},
  {k:'lowerFaceMM', n:'Lower face height Sn–Me′',u:'mm',lo:60, hi:75}
];
function phCompute(){
  const R = {};
  const P = phC;
  const Tr=P('Tr'), G=P('G'), Sn=P('Sn'), Me=P("Me'")||P("Gn'"), Sto=P('Sto'),
        Pog=P("Pog'"), Pn=P('Pn'), Nn=P("N'"), Cm=P('Cm'), UL=P('UL'), LL=P('LL'),
        Si=P('Si'), C=P('C'), En=P('En'), Ex=P('Ex'), Sa=P('Sa'), Sba=P('Sba');
  const mm = px => phMM(px);
  if(Tr&&G&&Sn&&Me){
    const a=phDist(Tr,G), b=phDist(G,Sn), c=phDist(Sn,Me), t=a+b+c;
    if(t>0){ R.thirdU=a/t*100; R.thirdM=b/t*100; R.thirdL=c/t*100; }
  }
  if(Sn&&Sto&&Me){
    const t=phDist(Sn,Me);
    if(t>0){ R.ulRatio=phDist(Sn,Sto)/t*100; R.llRatio=phDist(Sto,Me)/t*100; }
  }
  if(G&&Pog&&Nn&&Pn) R.nasofacial = phAngLines(G,Pog,Nn,Pn);
  if(Nn&&Pn&&Pog)    R.nasomental = phAng3(Nn,Pn,Pog);
  if(Me&&C&&Si)      R.mentocervical = phAngLines(Me,C,G&&Pog?G:Me,G&&Pog?Pog:C);
  if(Si&&Pog&&C)     R.lipChinThroat = phAng3(Si,Pog,C);
  if(Cm&&Sn&&UL)     R.nasolabialP = phAng3(Cm,Sn,UL);
  if(LL&&Si&&Pog)    R.labiomentalP = phAng3(LL,Si,Pog);
  if(G&&Sn&&Pog)     R.convexityP = 180-phAng3(G,Sn,Pog);
  if(G&&Pog){ const t=Math.atan2(Pog.x-G.x, Pog.y-G.y)*180/Math.PI; R.facialTilt = Math.abs(t); }
  if(Nn&&Pn&&Sn){
    const nasalH = phDist(Nn,Sn), proj = phDist(Sn,Pn);
    if(nasalH>0) R.goodeRatio = proj/nasalH*100;
    R.nasalHeight = mm(nasalH);
  }
  if(En&&Ex) R.canthalTilt = Math.abs(Math.atan2(En.y-Ex.y, Math.abs(En.x-Ex.x))*180/Math.PI);
  if(Sa&&Sba){ R.earLength = mm(phDist(Sa,Sba));
    if(Nn&&Sn&&phDist(Nn,Sn)>0) R.earFace = phDist(Sa,Sba)/phDist(Nn,Sn)*100; }
  if(Pog&&C) R.throatLen = mm(phDist(Pog,C));
  if(Sn&&Me) R.lowerFaceMM = mm(phDist(Sn,Me));
  return R;
}
function phNeedsOf(k){
  const need = {
    thirdU:['Tr','G','Sn',"Me'"], thirdM:['Tr','G','Sn',"Me'"], thirdL:['Tr','G','Sn',"Me'"],
    ulRatio:['Sn','Sto',"Me'"], llRatio:['Sn','Sto',"Me'"],
    nasofacial:['G',"Pog'","N'",'Pn'], nasomental:["N'",'Pn',"Pog'"],
    mentocervical:["Me'",'C','G',"Pog'"], lipChinThroat:['Si',"Pog'",'C'],
    nasolabialP:['Cm','Sn','UL'], labiomentalP:['LL','Si',"Pog'"], convexityP:['G','Sn',"Pog'"],
    facialTilt:['G',"Pog'"], goodeRatio:["N'",'Pn','Sn'], nasalHeight:["N'",'Sn'],
    canthalTilt:['En','Ex'], earLength:['Sa','Sba'], earFace:['Sa','Sba',"N'",'Sn'],
    throatLen:["Pog'",'C'], lowerFaceMM:['Sn',"Me'"]
  }[k] || [];
  return need.filter(x=>!PH.lm[x]);
}
function phRowsHTML(R, forReport){
  let html = `<table class="${forReport?'':'v15-tbl'}">${forReport?'<thead><tr><th style="width:34%">Parameter</th><th style="width:16%">Norm</th><th style="width:14%">Measured</th><th>Interpretation</th></tr></thead>':'<thead><tr><th>Parameter</th><th class="n">Norm</th><th class="n">Value</th></tr></thead>'}<tbody>`;
  PH_NORMS.forEach(p=>{
    const v = R[p.k];
    const has = v!==undefined && v!==null && !Number.isNaN(v);
    const miss = phNeedsOf(p.k);
    const txt = has ? v.toFixed(1)+(p.u==='%'?' %':p.u==='mm'?' mm':'°')
      : (p.u==='mm' && scaleMM===null && !miss.length ? 'needs calibration' : miss.length?'needs '+miss.join(', '):'—');
    const cls = has ? (v<p.lo?'v-low':v>p.hi?'v-high':'v-norm') : 'v-na';
    const interp = has ? (v<p.lo?'Below the reference range':v>p.hi?'Above the reference range':'Within the reference range') : 'Not computed';
    html += forReport
      ? `<tr><td>${p.n}</td><td>${p.lo}–${p.hi}${p.u==='%'?' %':p.u==='mm'?' mm':'°'}</td><td class="${cls}">${txt}</td><td>${interp}</td></tr>`
      : `<tr class="${has?'':'v15-off'}"><td>${p.n}</td><td class="n">${p.lo}–${p.hi}</td><td class="n">${txt}</td></tr>`;
  });
  return html+'</tbody></table>';
}
function phUpdateAnalysis(){
  const box = $('phAnalysis');
  if(!PH.img){ box.innerHTML = '<p class="hint">No photograph loaded.</p>'; return; }
  const R = phCompute();
  PH.results = R;
  let head = '';
  if(!PH.accepted) head += `<div class="v15-warnbox">The fit has not been accepted, so these values are provisional.</div>`;
  else if(PH.dirty) head += `<div class="v15-warnbox">Points were changed after the fit was accepted — re-check them, then accept again.</div>`;
  if(scaleMM===null) head += `<div class="v15-warnbox">The cephalogram is not calibrated, so photographic millimetre values are suppressed. Angles and proportions remain valid.</div>`;
  box.innerHTML = head + phRowsHTML(R,false);
}

/* ---------- morphing ---------- */
const phCanvas = document.createElement('canvas');
let phWarpPending = false;
$('phMorph').addEventListener('click', e=>{
  PH.morph = !PH.morph;
  e.target.classList.toggle('on', PH.morph);
  e.target.textContent = PH.morph ? 'Morphing on' : 'Morphing off';
  if(!PH.morph){ photoImgEl.setAttribute('href', PH.src||''); $('phMorphState').textContent='Morphing off — the original photograph is shown.'; }
  else phQueueWarp();
});
$('phRewarp').addEventListener('click', ()=>phQueueWarp(true));
$('phMorphAmt').addEventListener('input', e=>{ PH.morphAmt=(+e.target.value)/100; $('phMorphAmtO').textContent=e.target.value+'%'; phQueueWarp(); });
$('phSigma').addEventListener('input', e=>{ PH.sigma=(+e.target.value)/100; $('phSigmaO').textContent=PH.sigma.toFixed(2); phQueueWarp(); });
document.addEventListener('ceph:simulated', ()=>phQueueWarp());

function phQueueWarp(force){
  if(phWarpPending) return;
  phWarpPending = true;
  requestAnimationFrame(()=>{ phWarpPending=false; try{ phWarp(force); }catch(err){ console.warn('photo warp failed', err); } });
}
function phWarp(){
  if(!PH.img || !PH.morph) return;
  const sim = V15.lastSim;
  if(!sim || !sim.after || !sim.after.length || sim.after.length!==sim.before.length){
    $('phMorphState').textContent = 'Run a VTO simulation to drive the morph.';
    photoImgEl.setAttribute('href', PH.src||'');
    return;
  }
  const pairs = [];
  for(let i=0;i<sim.before.length;i++){
    const dx = sim.after[i].x - sim.before[i].x, dy = sim.after[i].y - sim.before[i].y;
    pairs.push({x:sim.before[i].x, y:sim.before[i].y, dx, dy});
  }
  const moved = pairs.some(p=>Math.abs(p.dx)>0.2||Math.abs(p.dy)>0.2);
  if(!moved){
    photoImgEl.setAttribute('href', PH.src||'');
    $('phMorphState').textContent = 'No soft-tissue movement in the current simulation — the photograph is unchanged.';
    return;
  }
  /* work in photo-local pixels, but measure distances in ceph space */
  const cols = 40, rows = 40;
  const W = PH.natW, H = PH.natH;
  const sigma = Math.max(8, PH.sigma * base.h);
  const two = 2*sigma*sigma;
  const c = phCos(), s = phSin(), inv = 1/PH.s;
  const src = [], dst = [];
  for(let r=0;r<=rows;r++){
    for(let q=0;q<=cols;q++){
      const u = q*W/cols, v = r*H/rows;
      const p = L2C(u,v);
      let wsum=0, dxs=0, dys=0, wmax=0;
      for(let i=0;i<pairs.length;i++){
        const P=pairs[i];
        const d2=(p.x-P.x)**2+(p.y-P.y)**2;
        const w=Math.exp(-d2/two);
        if(w<1e-4) continue;
        wsum+=w; dxs+=w*P.dx; dys+=w*P.dy; if(w>wmax) wmax=w;
      }
      let Dx=0, Dy=0;
      if(wsum>0){ Dx=(dxs/wsum)*wmax*PH.morphAmt; Dy=(dys/wsum)*wmax*PH.morphAmt; }
      /* ceph displacement -> photo-local displacement */
      const lu = ( c*Dx + s*Dy)*inv;
      const lv = (-s*Dx + c*Dy)*inv;
      src.push({x:u, y:v});
      dst.push({x:u+lu, y:v+lv});
    }
  }
  phCanvas.width = W; phCanvas.height = H;
  const ctx = phCanvas.getContext('2d');
  ctx.clearRect(0,0,W,H);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  const idx = (r,q)=>r*(cols+1)+q;
  for(let r=0;r<rows;r++){
    for(let q=0;q<cols;q++){
      const a=idx(r,q), b=idx(r,q+1), d=idx(r+1,q+1), e=idx(r+1,q);
      phTri(ctx, src[a],src[b],src[d], dst[a],dst[b],dst[d]);
      phTri(ctx, src[a],src[d],src[e], dst[a],dst[d],dst[e]);
    }
  }
  const url = phCanvas.toDataURL('image/png');
  photoImgEl.setAttribute('href', url);
  photoImgEl.setAttributeNS('http://www.w3.org/1999/xlink','href', url);
  const maxD = Math.max(...pairs.map(p=>Math.hypot(p.dx,p.dy)));
  const mmD = phMM(maxD);
  $('phMorphState').textContent = `Photograph warped by the VTO soft-tissue field · largest displacement ${mmD!==null?mmD.toFixed(1)+' mm':maxD.toFixed(1)+' px'} · falloff ${PH.sigma.toFixed(2)} of face height · amount ${(PH.morphAmt*100).toFixed(0)}%.`;
}
function phTri(ctx, s0,s1,s2, d0,d1,d2){
  const det = s0.x*(s1.y-s2.y) - s1.x*(s0.y-s2.y) + s2.x*(s0.y-s1.y);
  if(Math.abs(det)<1e-9) return;
  const a = (d0.x*(s1.y-s2.y) + d1.x*(s2.y-s0.y) + d2.x*(s0.y-s1.y))/det;
  const c = (d0.x*(s2.x-s1.x) + d1.x*(s0.x-s2.x) + d2.x*(s1.x-s0.x))/det;
  const e = (d0.x*(s1.x*s2.y-s2.x*s1.y) + d1.x*(s2.x*s0.y-s0.x*s2.y) + d2.x*(s0.x*s1.y-s1.x*s0.y))/det;
  const b = (d0.y*(s1.y-s2.y) + d1.y*(s2.y-s0.y) + d2.y*(s0.y-s1.y))/det;
  const d = (d0.y*(s2.x-s1.x) + d1.y*(s0.x-s2.x) + d2.y*(s1.x-s0.x))/det;
  const fy= (d0.y*(s1.x*s2.y-s2.x*s1.y) + d1.y*(s2.x*s0.y-s0.x*s2.y) + d2.y*(s0.x*s1.y-s1.x*s0.y))/det;
  /* grow the destination triangle a hair so adjacent cells leave no seam */
  const cx=(d0.x+d1.x+d2.x)/3, cy=(d0.y+d1.y+d2.y)/3, g=1.1;
  const gp=p=>({x:p.x+(p.x-cx===0?0:(p.x>cx?g:-g)), y:p.y+(p.y>cy?g:-g)});
  const e0=gp(d0), e1=gp(d1), e2=gp(d2);
  ctx.save();
  ctx.beginPath(); ctx.moveTo(e0.x,e0.y); ctx.lineTo(e1.x,e1.y); ctx.lineTo(e2.x,e2.y); ctx.closePath(); ctx.clip();
  ctx.transform(a,b,c,d,e,fy);
  ctx.drawImage(PH.img, 0, 0);
  ctx.restore();
}

/* ---------- report hook ---------- */
V15.reportHooks.push(function(){
  if(!PH.img) return '';
  const R = PH.results || phCompute();
  let html = `<h3>Facial photographic analysis</h3>`;
  html += `<p class="sub">Superimposed lateral photograph, fitted to the cephalometric tracing by a similarity transform on ${
    Object.keys(PH.fitLocal).length} anchor${Object.keys(PH.fitLocal).length===1?'':'s'}${
    PH.rms!==null?` with a residual of ${PH.rms.toFixed(2)} px${phMM(PH.rms)!==null?` (${phMM(PH.rms).toFixed(2)} mm)`:''}`:''}. ${
    PH.accepted?'The fit was accepted':'<strong>The fit was not accepted — values are provisional</strong>'}${
    scaleMM!==null && PH.accepted?`, and the photograph inherits the film calibration at ${(1/(PH.s*scaleMM)).toFixed(2)} photograph px per mm`:''}.</p>`;
  html += phRowsHTML(R, true);
  const say = [];
  if(R.thirdU!==undefined) say.push(`The facial thirds divide ${R.thirdU.toFixed(0)} / ${R.thirdM.toFixed(0)} / ${R.thirdL.toFixed(0)} percent, ${
    Math.max(Math.abs(R.thirdU-33.3),Math.abs(R.thirdM-33.3),Math.abs(R.thirdL-33.3))>4?'so the face is vertically disproportionate':'which is a balanced vertical proportion'}.`);
  if(R.ulRatio!==undefined) say.push(`Within the lower third the upper lip occupies ${R.ulRatio.toFixed(0)}% against the ideal one third.`);
  if(R.nasolabialP!==undefined) say.push(`The photographic nasolabial angle of ${R.nasolabialP.toFixed(1)}° ${
    Math.abs((results&&results.Nasolabial)||NaN)?`compares with ${results.Nasolabial!==null&&results.Nasolabial!==undefined?results.Nasolabial.toFixed(1)+'° measured on the cephalogram; a difference over about 5° usually means the lip posture differed between the two records':'no cephalometric value'}`:''}.`);
  if(R.convexityP!==undefined) say.push(`Photographic facial convexity is ${R.convexityP.toFixed(1)}°.`);
  if(R.facialTilt!==undefined) say.push(`The facial plane sits ${R.facialTilt.toFixed(1)}° from true vertical in the photographed head position.`);
  if(say.length) html += `<div class="v15-narr"><div class="v15-para"><p>${say.join(' ')}</p>
    <p class="v15-from">Derived from: photographic landmarks · fit transform · film calibration</p></div></div>`;
  if(PH.morph && V15.lastSim) html += `<p class="sub">The predicted photograph shown in the viewer is warped by the same soft-tissue displacement field used for the VTO silhouette, with a Gaussian falloff of ${PH.sigma.toFixed(2)} of the face height.</p>`;
  return html;
});

phRenderChips();

})();
});
</script>

<!-- ==========================================================================
     v10 — INTERFACE POLISH LAYER
     Purely presentational + workflow ergonomics. No clinical maths is touched.
     ========================================================================== -->
<style>
  /* ---- compact, calmer controls -------------------------------------- */
  .btn{padding:7px 11px;border-radius:9px;font-size:.82rem;font-weight:600;line-height:1.25}
  .btn.secondary{border-color:#d8e5f0}
  .button-row,.button-row-3{gap:6px}
  input[type=text],input[type=number],input[type=file],select,textarea{padding:7px 10px;border-radius:9px;font-size:.84rem}
  .patient-info,.controls,.section{padding:10px 11px;margin-bottom:9px;border-radius:11px;box-shadow:0 4px 14px rgba(16,36,52,.05)}
  .patient-info h3,.section h3{font-size:.9rem;margin-bottom:8px}
  .patient-grid{gap:7px}
  .stack{gap:7px}
  .toggle{font-size:.79rem}
  .tabs{gap:4px;padding:4px}
  .tabs button{padding:7px 5px;font-size:.82rem}

  /* ---- app frame never overflows the viewport ------------------------ */
  @media (min-width:901px){
    html,body{height:100%}
    body{overflow:hidden}
    .container{height:calc(100vh - 64px);height:calc(100dvh - 64px);align-items:stretch}
    .left-panel{overflow:auto;height:100%;padding:12px}
    .right-panel{width:376px;flex:0 0 376px;position:static;height:100%;max-height:none;padding:12px}
  }

  /* ---- stage tab strip replaces the accordion chevrons ---------------- */
  .stagebar{display:flex;gap:4px;overflow-x:auto;padding:4px;margin:0 0 9px;background:#e7eef5;border-radius:11px;scrollbar-width:thin}
  .stagebar button{flex:0 0 auto;border:none;background:transparent;color:var(--muted);font-weight:600;
    font-size:.78rem;padding:6px 10px;border-radius:8px;cursor:pointer;white-space:nowrap}
  .stagebar button[aria-pressed=true]{background:#fff;color:var(--primary-2);box-shadow:0 2px 7px rgba(16,36,52,.1)}
  .stagebar button .dot{display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--ok);margin-left:5px;opacity:0}
  .stagebar button.done .dot{opacity:1}
  body.stagetabs .section.acc>h3{cursor:default}
  body.stagetabs .section.acc>h3::after{display:none}
  /* the strip is the navigation, so collapsed stages are not repeated below it */
  body.stagetabs .tabpanel:has(>.stagebar) .section.acc:not(.open){display:none}

  /* ---- calibration control + floating popover card -------------------- */
  .caldock{position:absolute;top:104px;right:14px;z-index:22}
  .caldock>button{border:1px solid rgba(255,255,255,.25);background:rgba(13,19,25,.72);color:#fff;
    border-radius:999px;padding:6px 12px;font-size:.76rem;font-weight:600;cursor:pointer;backdrop-filter:blur(4px)}
  .caldock>button.ok{border-color:rgba(45,170,110,.6);color:#8ff0bf}
  /* the card is fixed-positioned from the button rect, so no flex/overflow
     context (the command bar) can clip it or squash the input */
  .calpop{display:none;position:fixed;width:268px;background:var(--surface);z-index:2200;
    border:1px solid var(--border);border-radius:12px;padding:12px;box-shadow:0 18px 40px rgba(12,28,42,.28)}
  .calpop.open{display:block}
  .calpop h4{margin:0 0 8px;font-size:.86rem}
  .calpop label.callab{display:block;font-size:.75rem;font-weight:600;color:var(--muted);margin:0 0 4px}
  .calpop input[type=number]{width:100%;display:block}
  .calpop .btn{width:100%;margin-top:8px}
  .calpop #calibInfo{margin:8px 0 0;font-size:.76rem}
  .calpop #calibInfo.cal-err{color:var(--danger);font-weight:600}
  .calpop .calpx{font-size:.75rem;color:var(--primary-2);font-weight:600;margin-top:6px}
  .calpop .help-icon{float:right}
  .calbanner{display:none;align-items:center;gap:8px;margin:0 0 8px;padding:6px 10px;border-radius:9px;
    background:#fdf3e2;border:1px solid #f0d9ae;color:#8a5a12;font-size:.76rem;cursor:pointer;width:100%;text-align:left}
  body:not(.cal-ok) #panel-lm .calbanner{display:flex}


  /* ---- marquee zoom rubber band -------------------------------------- */
  .marqbox{position:absolute;border:1.5px dashed #2fe3c6;background:rgba(47,227,198,.12);pointer-events:none;z-index:24;display:none}
  body.marq-mode #cephSvg{cursor:crosshair}

  /* ---- analysis slide-over ------------------------------------------- */
  .slideover{position:fixed;inset:0 0 0 auto;width:min(680px,100%);background:var(--surface);z-index:60;
    transform:translateX(102%);transition:transform .24s ease;box-shadow:-18px 0 40px rgba(12,28,42,.22);
    display:flex;flex-direction:column}
  .slideover.open{transform:none}
  .slideover header{position:static;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 14px}
  .slideover .sobody{overflow:auto;padding:14px;flex:1}
  .sotabs{display:flex;gap:4px;padding:6px 12px;background:#eef4f9;border-bottom:1px solid var(--border);overflow-x:auto}
  .sotabs button{flex:0 0 auto;border:none;background:transparent;font-weight:600;font-size:.8rem;color:var(--muted);
    padding:6px 10px;border-radius:8px;cursor:pointer;white-space:nowrap}
  .sotabs button[aria-pressed=true]{background:#fff;color:var(--primary-2);box-shadow:0 2px 7px rgba(16,36,52,.1)}
  .soscrim{position:fixed;inset:0;background:rgba(10,24,36,.35);z-index:59;display:none}
  .soscrim.open{display:block}
  @media (max-width:900px){ .slideover{width:100%} }
</style>
<div class="soscrim" id="soScrim"></div>
<aside class="slideover" id="slideOver" aria-hidden="true">
  <header><strong style="font-size:.95rem">Analysis &amp; results</strong>
    <button class="btn secondary" id="soClose" type="button">Close</button></header>
  <div class="sotabs" id="soTabs"></div>
  <div class="sobody" id="soBody"></div>
</aside>
<script>
document.addEventListener('DOMContentLoaded', function(){
  var $=function(id){return document.getElementById(id);};
  /* heading text without the help-tooltip contents */
  function headText(h){
    if(!h) return '';
    var c=h.cloneNode(true);
    [].slice.call(c.querySelectorAll('.help-icon')).forEach(function(n){ n.remove(); });
    return (c.textContent||'').replace(/\s+/g,' ').trim();
  }

  /* ---------- 1 · stage tab strips instead of stacked accordions ------- */
  document.body.classList.add('stagetabs');
  document.querySelectorAll('.tabpanel').forEach(function(panel){
    var secs=[].slice.call(panel.querySelectorAll('.section.acc[data-stage]'));
    if(secs.length<2) return;
    var bar=document.createElement('div'); bar.className='stagebar'; bar.setAttribute('role','tablist');
    secs.forEach(function(sec){
      var h=sec.querySelector('h3');
      var label=(headText(h)||sec.dataset.stage).replace(/^\d+\s*·\s*/,'');
      var b=document.createElement('button'); b.type='button';
      b.innerHTML=label+'<span class="dot"></span>';
      b.dataset.stage=sec.dataset.stage;
      b.addEventListener('click',function(){ if(!sec.classList.contains('open') && h) h.click(); sync(); });
      bar.appendChild(b);
    });
    panel.insertBefore(bar, panel.firstChild);
    function sync(){
      [].slice.call(bar.children).forEach(function(b){
        var sec=panel.querySelector('.section.acc[data-stage="'+b.dataset.stage+'"]');
        b.setAttribute('aria-pressed', sec && sec.classList.contains('open') ? 'true':'false');
      });
    }
    new MutationObserver(sync).observe(panel,{subtree:true,attributes:true,attributeFilter:['class']});
    sync();
  });

  /* ---------- 2 · calibration control + floating card ------------------ */
  (function(){
    var wrap=document.querySelector('.viewer-wrap');
    var sec=null;
    [].slice.call(document.querySelectorAll('.right-panel .section')).some(function(s){
      if(/^calibration$/i.test(headText(s.querySelector('h3')))){ sec=s; return true; }
      return false;
    });
    if(!wrap||!sec) return;

    var dock=document.createElement('div'); dock.className='caldock';
    dock.innerHTML='<button type="button" id="calBtn" title="Set the millimetre scale">⇔ Calibrate</button>';
    wrap.appendChild(dock);

    /* the card lives on <body> so no ancestor overflow/flex can clip it */
    var pop=document.createElement('div'); pop.className='calpop'; pop.setAttribute('role','dialog');
    pop.innerHTML='<h4>Calibration</h4>';
    var help=sec.querySelector('.help-icon'); if(help) pop.firstChild.appendChild(help);
    var body=sec.querySelector('.acc-body')||sec;
    [].slice.call(body.children).forEach(function(n){ pop.appendChild(n); });
    sec.remove();
    document.body.appendChild(pop);

    var input=$('calibDistance'), apply=$('applyCalib'), info=$('calibInfo');
    if(input){
      var lab=document.createElement('label'); lab.className='callab'; lab.setAttribute('for','calibDistance');
      lab.textContent='Known distance (mm)';
      input.parentNode.insertBefore(lab,input);
      input.setAttribute('inputmode','decimal');
      input.addEventListener('keydown',function(e){ if(e.key==='Enter'){ e.preventDefault(); apply&&apply.click(); } });
    }
    var px=document.createElement('div'); px.className='calpx';
    if(info) info.parentNode.insertBefore(px, info);
    var note=document.createElement('div'); note.className='mini-note'; note.style.marginTop='6px';
    note.textContent='No ruler on the film? Leave it uncalibrated — angles still compute, every millimetre parameter is suppressed.';
    pop.appendChild(note);

    function state(){ try{ return window.__ceph.calState(); }catch(e){ return {calibrated:false,hasPoints:false,px:null,pxPerMm:null}; } }
    function anchor(){
      var barBtn=document.querySelector('.v12-btn[aria-label="Calibrate"]');
      if(barBtn && barBtn.getBoundingClientRect().width) return barBtn;
      return $('calBtn');
    }
    function place(){
      var r=anchor().getBoundingClientRect();
      var w=268, left=Math.min(Math.max(8, r.left), window.innerWidth-w-8);
      pop.style.left=left+'px';
      pop.style.top=Math.min(r.bottom+8, window.innerHeight-320)+'px';
    }
    function open(){
      var s=state();
      px.textContent = s.hasPoints ? 'Cal1–Cal2 = '+s.px.toFixed(1)+' px — enter the real distance below.'
                                   : 'Cal1 and Cal2 are not placed yet.';
      place(); pop.classList.add('open');
      if(input){ input.focus(); input.select(); }
    }
    function close(){ pop.classList.remove('open'); }
    function toggle(){ pop.classList.contains('open') ? close() : open(); }
    window.__calpop={open:open,close:close,toggle:toggle};

    $('calBtn').addEventListener('click',function(e){ e.stopPropagation(); toggle(); });
    document.addEventListener('click',function(e){
      if(pop.contains(e.target)||dock.contains(e.target)) return;
      close();
    });
    document.addEventListener('keydown',function(e){ if(e.key==='Escape') close(); });
    /* leaving the Landmarks module hides the popover, however the switch was triggered */
    document.addEventListener('ceph:module',close);
    window.addEventListener('resize',function(){ if(pop.classList.contains('open')) place(); });
    window.addEventListener('scroll',function(){ if(pop.classList.contains('open')) place(); },true);

    /* amber prompt inside the Landmarks module while the film is uncalibrated */
    var banner=document.createElement('button');
    banner.type='button'; banner.className='calbanner';
    banner.innerHTML='<span>⚠</span><span>Calibration pending — millimetre parameters are suppressed. Click to set the scale.</span>';
    banner.addEventListener('click',function(e){ e.stopPropagation(); open(); });
    var lmPanel=$('panel-lm'); if(lmPanel) lmPanel.insertBefore(banner, lmPanel.firstChild);

    /* every readout derives from engine state, never from the status prose */
    var autoOpened=false;
    function sync(){
      var s=state();
      document.body.classList.toggle('cal-ok', s.calibrated);
      var b=$('calBtn');
      b.classList.toggle('ok', s.calibrated);
      b.textContent = s.calibrated ? '⇔ '+s.pxPerMm.toFixed(2)+' px/mm' : '⇔ Calibrate';
      if(pop.classList.contains('open')){
        px.textContent = s.hasPoints ? 'Cal1–Cal2 = '+s.px.toFixed(1)+' px — enter the real distance below.'
                                     : 'Cal1 and Cal2 are not placed yet.';
      }
      /* first time both calibration points exist, bring the field to the user */
      if(!autoOpened && s.hasPoints && !s.calibrated){ autoOpened=true; open(); }
      if(window.__v12sync) window.__v12sync();
    }
    window.__calsync=sync;
    ['ceph:calibration','pointerup','change'].forEach(function(ev){ document.addEventListener(ev, function(){ setTimeout(sync,0); }, true); });
    var prog=$('progressText'); if(prog) new MutationObserver(sync).observe(prog,{childList:true,characterData:true,subtree:true});
    if(info) new MutationObserver(sync).observe(info,{childList:true,characterData:true,subtree:true});
    sync();
  })();


  /* ---------- 3 · marquee zoom + fit ---------------------------------- */
  (function(){
    var svg=$('cephSvg'), wrap=document.querySelector('.viewer-wrap'), dock=document.querySelector('.zoomdock');
    if(!svg||!wrap||!dock||!window.__ceph) return;
    var btn=document.createElement('button');
    btn.id='zdMarq'; btn.type='button'; btn.setAttribute('aria-label','Marquee zoom');
    btn.setAttribute('aria-pressed','false'); btn.style.fontSize='.72rem'; btn.textContent='⛶';
    btn.title='Marquee zoom (Z) — drag a rectangle to magnify that area';
    dock.insertBefore(btn, dock.children[3]||null);
    var box=document.createElement('div'); box.className='marqbox'; wrap.appendChild(box);
    var on=false, start=null;
    function setOn(v){ on=v; btn.setAttribute('aria-pressed',v?'true':'false'); document.body.classList.toggle('marq-mode',v); }
    btn.addEventListener('click',function(){ setOn(!on); });
    document.addEventListener('keydown',function(e){
      if(/input|select|textarea/i.test(e.target.tagName)) return;
      if(e.ctrlKey||e.metaKey||e.altKey) return;
      if(e.key==='z'||e.key==='Z'){ setOn(!on); }
      if(e.key==='0'){ window.__ceph.fitView(); }
    });
    function toSvg(evt){ var p=svg.createSVGPoint(); p.x=evt.clientX; p.y=evt.clientY;
      return p.matrixTransform(svg.getScreenCTM().inverse()); }
    svg.addEventListener('pointerdown',function(e){
      if(!on) return;
      e.stopPropagation(); e.preventDefault();
      var wr=wrap.getBoundingClientRect();
      start={sx:e.clientX, sy:e.clientY, p:toSvg(e), wr:wr};
      box.style.display='block'; box.style.left=(e.clientX-wr.left)+'px'; box.style.top=(e.clientY-wr.top)+'px';
      box.style.width='0px'; box.style.height='0px';
      svg.setPointerCapture(e.pointerId);
    },true);
    svg.addEventListener('pointermove',function(e){
      if(!on||!start) return;
      e.stopPropagation();
      var wr=start.wr;
      var x=Math.min(e.clientX,start.sx)-wr.left, y=Math.min(e.clientY,start.sy)-wr.top;
      box.style.left=x+'px'; box.style.top=y+'px';
      box.style.width=Math.abs(e.clientX-start.sx)+'px'; box.style.height=Math.abs(e.clientY-start.sy)+'px';
    },true);
    svg.addEventListener('pointerup',function(e){
      if(!on||!start) return;
      e.stopPropagation(); e.preventDefault();
      box.style.display='none';
      var p2=toSvg(e), p1=start.p; start=null;
      var x=Math.min(p1.x,p2.x), y=Math.min(p1.y,p2.y),
          w=Math.abs(p2.x-p1.x), h=Math.abs(p2.y-p1.y);
      if(w>6&&h>6) window.__ceph.setViewRect(x,y,w,h);
      setOn(false);
    },true);
  })();

  /* ---------- 4 · analysis slide-over --------------------------------- */
  (function(){
    var so=$('slideOver'), scrim=$('soScrim'), body=$('soBody'), tabs=$('soTabs');
    var SRC=[{id:'reportSection',label:'Cephalometric analysis'},
             {id:'vtoReadout',   label:'VTO readout'},
             {id:'vtoOut',       label:'VTO movements'}];
    var activeIdx=0;
    SRC.forEach(function(s,i){
      var b=document.createElement('button'); b.type='button'; b.textContent=s.label;
      b.addEventListener('click',function(){ activeIdx=i; render(); });
      tabs.appendChild(b);
    });
    function render(){
      [].slice.call(tabs.children).forEach(function(b,i){ b.setAttribute('aria-pressed', i===activeIdx?'true':'false'); });
      var src=$(SRC[activeIdx].id);
      var html=src? src.innerHTML.trim() : '';
      body.className='sobody report';
      body.innerHTML = html || '<p class="mini-note">Nothing computed yet — run “Compute all parameters” or “Compute VTO”.</p>';
    }
    function open(i){ if(i!==undefined) activeIdx=i; render(); so.classList.add('open'); scrim.classList.add('open'); so.setAttribute('aria-hidden','false'); }
    function close(){ so.classList.remove('open'); scrim.classList.remove('open'); so.setAttribute('aria-hidden','true'); }
    $('soClose').addEventListener('click',close);
    scrim.addEventListener('click',close);
    document.addEventListener('keydown',function(e){ if(e.key==='Escape' && so.classList.contains('open')) close(); });
    window.inkdOpenAnalysis=open;

    function addBtn(afterEl, label, idx){
      if(!afterEl) return;
      var b=document.createElement('button'); b.type='button'; b.className='btn'; b.textContent=label;
      b.style.marginTop='8px'; b.style.width='100%';
      b.addEventListener('click',function(){ open(idx); });
      afterEl.parentNode.insertBefore(b, afterEl);
    }
    addBtn($('reportSection'),'Open full analysis ⟶',0);
    addBtn($('vtoOut'),'Open VTO results ⟶',1);
    /* results in the sidebar stay collapsed to a preview so the panel never
       becomes a long scroll; the full tables live in the slide-over */
    [['reportSection',260],['vtoOut',220]].forEach(function(pair){
      var e=$(pair[0]); if(!e) return;
      e.style.maxHeight=pair[1]+'px'; e.style.overflow='hidden';
      e.style.webkitMaskImage='linear-gradient(#000 70%,transparent)';
      e.style.maskImage='linear-gradient(#000 70%,transparent)';
    });
    /* auto-surface the results the moment a computation finishes */
    ['computeBtn','vtoCompute'].forEach(function(id,i){
      var b=$(id); if(b) b.addEventListener('click',function(){ setTimeout(function(){ open(i===0?0:1); },80); });
    });
  })();
});
</script>

<!-- ==========================================================================
     v11 — APPLICATION SHELL
     Fixed-frame workspace: film canvas left, written content right, module
     switch on top of the canvas, floating tools bottom-right. Presentation
     and ergonomics only — no clinical maths is touched.
     ========================================================================== -->
<style>
  /* ---------- fixed frame ------------------------------------------------ */
  @media (min-width:901px){
    html,body{height:100%;overflow:hidden}
    .container{height:calc(100dvh - var(--v11-head,60px));align-items:stretch;overflow:hidden}
    .left-panel{display:flex;flex-direction:column;gap:8px;overflow:hidden;padding:10px;height:100%}
    .viewer-wrap{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;margin:0}
    #cephSvg{flex:1 1 auto;min-height:0;height:auto;width:100%}
    .right-panel{width:404px;flex:0 0 404px;height:100%;max-height:none;position:static;
      display:flex;flex-direction:column;overflow:hidden;padding:0}
    .right-panel .tabpanel:not([hidden]){flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;padding:10px 12px 18px;display:block}
  }
  /* the canvas mode switch is the only module navigation */
  .right-panel .tabs{display:none}
  /* ---------- canvas top bar --------------------------------------------- */
  .v11-top{display:flex;align-items:center;gap:8px;flex-wrap:wrap;background:var(--surface);
    border:1px solid var(--border);border-radius:12px;padding:6px 8px;box-shadow:0 3px 12px rgba(16,36,52,.05)}
  .v11-modes{display:flex;gap:3px;background:#e7eef5;padding:3px;border-radius:10px;flex:0 0 auto}
  .v11-modes button{border:none;background:transparent;color:var(--muted);font-weight:700;font-size:.78rem;
    padding:6px 12px;border-radius:8px;cursor:pointer;white-space:nowrap;display:flex;align-items:center;gap:6px}
  .v11-modes button[aria-pressed=true]{background:#fff;color:var(--primary-2);box-shadow:0 2px 8px rgba(16,36,52,.12)}
  .v11-modes button i{font-style:normal;font-size:.9rem;line-height:1}
  .v11-spacer{flex:1 1 auto;min-width:0}
  /* layer toggles relocated off the film, rendered as quiet chips */
  .v11-top .layerbar{position:static;max-width:none;display:flex;flex-wrap:wrap;gap:4px;align-items:center}
  .v11-top .layerbar button{background:#eef4f9;border:1px solid var(--border);color:var(--muted);
    padding:5px 9px;font-size:.71rem;border-radius:8px;backdrop-filter:none}
  .v11-top .layerbar button[aria-pressed=true]{background:#e2f7ea;border-color:#bfe6ce;color:#1f5136}
  .v11-top .stateswitch{background:#e7eef5;border:1px solid var(--border);padding:2px}
  .v11-top .stateswitch button{color:var(--muted);padding:4px 9px}
  .v11-top .stateswitch button[aria-pressed=true]{background:#fff;color:var(--primary-2)}
  .v11-top .layerbar .lbslide{background:#eef4f9;border:1px solid var(--border);color:var(--muted)}
  /* ---------- floating tool dock ----------------------------------------- */
  .zoomdock{right:14px;bottom:14px;top:auto;gap:5px}
  .zoomdock button{width:34px;height:34px;border-radius:10px;font-size:.95rem}
  /* calibration rides in the top bar, not over the radiograph */
  .v11-top .caldock{position:relative;top:auto;right:auto;flex:0 0 auto}
  .v11-top .caldock>button{background:#eef4f9;border:1px solid var(--border);color:var(--primary-2);backdrop-filter:none}
  .v11-top .caldock>button.ok{background:#e2f7ea;border-color:#bfe6ce;color:#1f5136}
  .v11-top .caldock .calpop{z-index:40}
  .legendbar,.deltastrip{margin-top:6px}
  .hintbar{margin-top:6px}
  .v11-hidden{display:none !important}
  /* ---------- right column: sticky actions + section control ------------- */
  .v11-actions{position:sticky;top:0;z-index:8;background:var(--surface);border-bottom:1px solid var(--border);
    padding:8px 12px;display:flex;flex-direction:column;gap:6px}
  .v11-actions .v11-title{display:flex;align-items:center;justify-content:space-between;gap:8px;
    font-size:.82rem;font-weight:700;color:var(--primary-2)}
  .v11-actions .grp{display:none;flex-wrap:wrap;gap:6px}
  .v11-actions .grp.on{display:flex}
  .v11-actions .btn,.v11-actions label.btn{padding:6px 10px;font-size:.76rem;flex:0 0 auto;margin:0}
  .v11-secctl{display:flex;gap:4px}
  .v11-secctl button{border:1px solid var(--border);background:#eef4f9;color:var(--muted);border-radius:8px;
    padding:4px 8px;font-size:.7rem;font-weight:600;cursor:pointer}
  /* collapsed stages keep their header so the panel reads as a document */
  body.stagetabs .tabpanel:has(>.stagebar) .section.acc:not(.open){display:block}
  body.stagetabs .section.acc>h3{cursor:pointer}
  body.stagetabs .section.acc>h3::after{display:block}
  .v11-help-pop b{color:#ffe066}
  @media (max-width:900px){
    .v11-modes{flex:1 1 100%;justify-content:space-between}
    .v11-modes button{flex:1 1 0;justify-content:center;padding:8px 4px;font-size:.7rem;gap:4px}
    .v11-modes button i{display:none}
    .v11-top .layerbar{gap:4px}
    .zoomdock{right:10px;bottom:10px}
    .v11-actions{position:static}
  }
</style>
<script>
document.addEventListener('DOMContentLoaded', function(){
  var $=function(id){return document.getElementById(id);};
  var left=document.querySelector('.left-panel'),
      right=document.querySelector('.right-panel'),
      wrap=document.querySelector('.viewer-wrap');
  if(!left||!right||!wrap) return;

  /* ---------- 1 · frame height tracks the header ----------------------- */
  var head=document.querySelector('header');
  function sizeFrame(){
    if(!head) return;
    document.documentElement.style.setProperty('--v11-head', head.offsetHeight+'px');
  }
  sizeFrame(); window.addEventListener('resize', sizeFrame);
  if(window.ResizeObserver && head) new ResizeObserver(sizeFrame).observe(head);

  /* ---------- 2 · module switch on top of the canvas ------------------- */
  var MODES=[
    {panel:'panel-lm', icon:'◎', label:'Landmarks', tip:'Plot cephalometric landmarks on the film'},
    {panel:'panel-tr', icon:'╱',  label:'Tracing',   tip:'Choose which planes, lines and angle arcs are drawn'},
    {panel:'panel-vto',icon:'⇄',  label:'VTO',       tip:'Profile silhouette, movable regions and the visual treatment objective'},
    {panel:'panel-rp', icon:'▤',  label:'Ceph report',    tip:'Compute the analysis, export HTML / PDF'}
  ];
  var top=document.createElement('div'); top.className='v11-top';
  var modes=document.createElement('div'); modes.className='v11-modes'; modes.setAttribute('role','tablist');
  MODES.forEach(function(m){
    var b=document.createElement('button'); b.type='button'; b.title=m.tip;
    b.innerHTML='<i>'+m.icon+'</i><span>'+m.label+'</span>';
    b.dataset.panel=m.panel;
    b.addEventListener('click',function(){
      var t=document.querySelector('.tabs button[data-panel="'+m.panel+'"]');
      if(t) t.click();
    });
    modes.appendChild(b);
  });
  top.appendChild(modes);
  var spacer=document.createElement('div'); spacer.className='v11-spacer'; top.appendChild(spacer);
  var lb=$('layerBar'); if(lb) top.appendChild(lb);
  left.insertBefore(top, left.firstChild);

  /* calibration chip joins the top bar so nothing floats over the film */
  var cal=document.querySelector('.caldock');
  if(cal) top.insertBefore(cal, lb || null);

  /* the film no longer carries a duplicate zoom row */
  wrap.querySelectorAll('.viewer-meta .button-row').forEach(function(r){ r.classList.add('v11-hidden'); });

  /* drop stage-strip buttons whose section was relocated */
  document.querySelectorAll('.stagebar button[data-stage]').forEach(function(b){
    if(!document.querySelector('.section.acc[data-stage="'+b.dataset.stage+'"]')) b.remove();
  });
  document.querySelectorAll('.stagebar').forEach(function(s){ if(s.children.length<2) s.classList.add('v11-hidden'); });

  /* ---------- 3 · right column action dock ----------------------------- */
  var dock=document.createElement('div'); dock.className='v11-actions';
  var titleRow=document.createElement('div'); titleRow.className='v11-title';
  var titleTxt=document.createElement('span'); titleTxt.textContent='Landmarks';
  var secctl=document.createElement('div'); secctl.className='v11-secctl';
  var bExp=document.createElement('button'); bExp.type='button'; bExp.textContent='Expand all';
  bExp.title='Open every section in this module';
  var bCol=document.createElement('button'); bCol.type='button'; bCol.textContent='Collapse all';
  bCol.title='Close every section in this module';
  secctl.appendChild(bExp); secctl.appendChild(bCol);
  titleRow.appendChild(titleTxt); titleRow.appendChild(secctl);
  dock.appendChild(titleRow);

  var groups={};
  MODES.forEach(function(m){
    var g=document.createElement('div'); g.className='grp'; g.dataset.panel=m.panel;
    groups[m.panel]=g; dock.appendChild(g);
  });
  right.insertBefore(dock, right.querySelector('.tabs') || right.firstChild);

  function moveTo(panel, id){
    var el=typeof id==='string' ? $(id) : id;
    if(el && groups[panel]) groups[panel].appendChild(el);
    return el;
  }
  /* primary actions live at the top of the column — never a scroll away */
  moveTo('panel-lm','donePlot');
  moveTo('panel-lm','saveSession');
  var loadLabel=$('loadSession') && $('loadSession').closest('label');
  if(loadLabel) moveTo('panel-lm', loadLabel);
  moveTo('panel-lm','clearAll');
  moveTo('panel-tr','traceAll');
  moveTo('panel-tr','traceNone');
  moveTo('panel-vto','vtoCompute');
  moveTo('panel-rp','computeBtn');
  moveTo('panel-rp','exportHTML');
  moveTo('panel-rp','printBtn');
  moveTo('panel-rp','copyBtn');
  ['panel-vto','panel-rp'].forEach(function(p,i){
    var b=document.createElement('button'); b.type='button'; b.className='btn secondary';
    b.textContent = i===0 ? 'VTO results ⟶' : 'Full analysis ⟶';
    b.title='Open the results panel over the film';
    b.addEventListener('click',function(){ if(window.inkdOpenAnalysis) window.inkdOpenAnalysis(i===0?1:0); });
    groups[p].appendChild(b);
  });
  /* tidy up any wrappers left empty by the move */
  document.querySelectorAll('.tabpanel .button-row,.tabpanel .button-row-3').forEach(function(r){
    if(!r.children.length) r.classList.add('v11-hidden');
  });

  /* ---------- 4 · independent, foldable sections ----------------------- */
  function panelOf(){ return document.querySelector('.tabpanel:not([hidden])'); }
  right.addEventListener('click',function(e){
    var h=e.target.closest('.section.acc>h3');
    if(!h || e.target.closest('.help-icon')) return;
    e.stopPropagation();
    h.parentNode.classList.toggle('open');
  },true);
  function setAll(on){
    var p=panelOf(); if(!p) return;
    p.querySelectorAll('.section.acc').forEach(function(s){ s.classList.toggle('open',on); });
  }
  bExp.addEventListener('click',function(){ setAll(true); });
  bCol.addEventListener('click',function(){ setAll(false); });

  /* ---------- 5 · keep every surface in sync with the active module ---- */
  function syncMode(){
    var active=null;
    document.querySelectorAll('.tabs button').forEach(function(t){
      if(t.getAttribute('aria-selected')==='true') active=t.dataset.panel;
    });
    if(!active) active='panel-lm';
    modes.querySelectorAll('button').forEach(function(b){
      b.setAttribute('aria-pressed', b.dataset.panel===active ? 'true':'false');
    });
    Object.keys(groups).forEach(function(p){ groups[p].classList.toggle('on', p===active); });
    var m=MODES.filter(function(x){return x.panel===active;})[0];
    titleTxt.textContent = m ? m.label : '';
    var p=document.getElementById(active);
    secctl.style.visibility = (p && p.querySelectorAll('.section.acc').length>1) ? 'visible':'hidden';
  }
  document.querySelectorAll('.tabs button').forEach(function(t){ t.addEventListener('click',function(){ setTimeout(syncMode,0); }); });
  new MutationObserver(syncMode).observe(document.querySelector('.tabs'),{subtree:true,attributes:true,attributeFilter:['aria-selected']});
  syncMode();

  /* ---------- 6 · floating tool dock: tooltips + node/Bézier help ------ */
  var TIPS={zdIn:'Zoom in (+)',zdOut:'Zoom out (−)',zdReset:'Fit the film to the frame (0)',
    zdPan:'Pan mode — drag to move the film',zdUndo:'Undo (Ctrl+Z)',zdRedo:'Redo (Ctrl+Shift+Z)',
    zdMarq:'Marquee zoom (Z) — drag a rectangle to magnify'};
  Object.keys(TIPS).forEach(function(id){ var b=$(id); if(b && !b.title) b.title=TIPS[id]; });
  var pop=$('keysPop');
  if(pop){
    var add=document.createElement('div');
    add.className='v11-help-pop';
    add.innerHTML='<div style="margin-top:8px;border-top:1px solid rgba(255,255,255,.18);padding-top:6px">'+
      '<b>Node &amp; Bézier editing</b></div>'+
      '<div><b>Trace profile</b> click along the soft-tissue outline, then <b>Finish</b></div>'+
      '<div><b>Edit nodes</b> drag a node to move the curve through it</div>'+
      '<div><b>Drag the blue handle</b> reshapes both sides symmetrically</div>'+
      '<div><b>Alt-drag a handle</b> breaks symmetry at sharp anatomy (nose tip, chin)</div>'+
      '<div><b>Double-click the curve</b> adds a node · <b>double-click a node</b> removes it</div>'+
      '<div><b>Curve fit</b> slider only changes handle length — the curve always passes through your nodes</div>'+
      '<div><b>Regions:</b> pick the role first, click each corner, then <b>Close region</b> (Enter)</div>';
    pop.appendChild(add);
  }
  var zd=document.querySelector('.zoomdock');
  if(zd && pop){
    var hb=document.createElement('button'); hb.type='button'; hb.textContent='?';
    hb.setAttribute('aria-label','Help — shortcuts, node and Bézier editing');
    hb.title='Help — shortcuts, node and Bézier editing';
    hb.addEventListener('click',function(e){ e.stopPropagation(); pop.classList.toggle('open'); });
    zd.appendChild(hb);
  }
});
</script>

<!-- ==========================================================================
     v12 — COMMAND BAR + WORKBENCH SIDEBAR
     The empty strip above the film becomes a fixed command bar: module switch,
     the actions for that module as compact icon buttons with hover tooltips,
     live calibration / progress readouts and the viewport tools. The right
     column keeps only content: points, regions, movements, measurements,
     interpretation and report. Presentation and ergonomics only — the clinical
     engine is untouched; every button proxies the original control.
     ========================================================================== -->
<style>
  .v12-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;row-gap:6px;overflow:visible;
    background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:5px 7px;
    box-shadow:0 3px 12px rgba(16,36,52,.05);scrollbar-width:thin}
  .v12-bar::-webkit-scrollbar{height:5px}
  .v12-bar::-webkit-scrollbar-thumb{background:#cdd9e4;border-radius:4px}
  .v12-grp{display:none;align-items:center;gap:4px;flex:0 0 auto}
  .v12-grp.on{display:flex}
  .v12-sep{flex:0 0 auto;width:1px;height:22px;background:var(--border)}
  .v12-spacer{flex:1 1 auto;min-width:4px}
  .v12-btn{position:relative;flex:0 0 auto;width:30px;height:30px;display:inline-flex;align-items:center;
    justify-content:center;border:1px solid var(--border);background:#f4f8fb;color:var(--primary-2);
    border-radius:9px;cursor:pointer;padding:0;transition:background .15s ease,border-color .15s ease,opacity .15s}
  .v12-btn svg{width:16px;height:16px;stroke:currentColor;fill:none;stroke-width:1.7;
    stroke-linecap:round;stroke-linejoin:round;pointer-events:none}
  .v12-btn:hover{background:#e6eff7;border-color:#b9cbdb}
  .v12-btn[aria-pressed=true]{background:#e2f7ea;border-color:#8ed3ab;color:#1c6b42;
    box-shadow:inset 0 0 0 1px #b8e6cb}
  .v12-btn.primary{background:var(--primary);border-color:var(--primary);color:#fff;width:auto;padding:0 11px;
    gap:6px;font-size:.76rem;font-weight:700}
  .v12-btn.primary:hover{background:var(--primary-2);border-color:var(--primary-2)}
  .v12-btn.primary span{white-space:nowrap}
  /* labelled (non-primary) buttons such as Calibrate keep their word visible */
  .v12-btn span{white-space:nowrap}
  .v12-btn:has(span):not(.primary){width:auto;padding:0 10px;gap:6px;font-size:.75rem;font-weight:700}
  .v12-btn.ok:not(.primary){background:#e2f7ea;border-color:#8ed3ab;color:#1c6b42}
  .v12-btn[disabled]{opacity:.4;cursor:not-allowed}
  .v12-btn::after{content:attr(data-tip);position:absolute;top:calc(100% + 7px);left:50%;transform:translateX(-50%) translateY(-3px);
    background:#12293c;color:#fff;font-size:.7rem;font-weight:500;line-height:1.35;padding:6px 9px;border-radius:8px;
    width:max-content;max-width:230px;white-space:normal;text-align:left;opacity:0;visibility:hidden;
    transition:opacity .14s ease,transform .14s ease;z-index:70;box-shadow:0 8px 20px rgba(9,24,36,.28)}
  .v12-btn:hover::after,.v12-btn:focus-visible::after,.v12-btn.tipopen::after{opacity:1;visibility:visible;transform:translateX(-50%) translateY(0)}
  /* nothing in the shell may set the page min-width */
  body.v12 .left-panel,body.v12 .right-panel,body.v12 .viewer-wrap,body.v12 .v11-top,body.v12 .v12-bar{min-width:0}
  body.v12 .v12-row,body.v12 .v12-grp,body.v12 .v11-modes{min-width:0;max-width:100%;overflow-x:auto;overflow-y:hidden;scrollbar-width:none}
  body.v12 .v12-row::-webkit-scrollbar,body.v12 .v12-grp::-webkit-scrollbar,body.v12 .v11-modes::-webkit-scrollbar{display:none}
  body.v12 .v12-row,body.v12 .v12-grp{flex-wrap:nowrap}
  .v12-btn.tip-l::after{left:0;transform:translateY(-3px)}
  .v12-btn.tip-l:hover::after,.v12-btn.tip-l:focus-visible::after,.v12-btn.tip-l.tipopen::after{transform:translateY(0)}
  .v12-btn.tip-r::after{left:auto;right:0;transform:translateY(-3px)}
  .v12-btn.tip-r:hover::after,.v12-btn.tip-r:focus-visible::after,.v12-btn.tip-r.tipopen::after{transform:translateY(0)}
  .v12-readout{display:flex;align-items:center;gap:8px;flex:0 0 auto;font-size:.72rem;color:var(--muted);white-space:nowrap}
  .v12-pill{display:inline-flex;align-items:center;gap:5px;background:#eef4f9;border:1px solid var(--border);
    border-radius:999px;padding:3px 9px;font-size:.71rem;font-weight:600;color:var(--muted)}
  .v12-pill.ok{background:#e2f7ea;border-color:#bfe6ce;color:#1f5136}
  .v12-pill.warn{background:#fdf0dd;border-color:#f0d5aa;color:#8a5b17}
  .v12-bar .zoomdock{position:static;display:flex;flex-flow:row nowrap;align-items:center;gap:4px;
    background:transparent;border:none;box-shadow:none;padding:0;margin:0;flex:0 0 auto;
    width:auto;height:auto;max-height:none;inset:auto;transform:none}
  .v12-bar .zoomdock button{width:30px;height:30px;border-radius:9px;font-size:.85rem;background:#f4f8fb;
    border:1px solid var(--border);color:var(--primary-2)}
  .v12-bar .zoomdock button[aria-pressed=true]{background:#e2f7ea;border-color:#8ed3ab;color:#1c6b42}
  .v12-src{position:absolute !important;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;
    clip-path:inset(50%);white-space:nowrap;border:0}
  body.v12 .v11-actions .grp{display:none !important}
  body.v12 .v11-top{padding:5px 7px;gap:7px;flex-wrap:nowrap;overflow-x:auto}
  body.v12 .left-panel{gap:6px}
  body.v12 .viewer-wrap .viewer-meta:first-child{margin:0 0 4px}
  body.v12 #calibChip{display:none}
  .v12-bar .caldock{position:relative;flex:0 0 auto;top:auto;right:auto;display:flex;align-items:center}
  .v12-bar .caldock>button:not(.v12-btn){display:none}
  /* the docked bar button must keep command-bar styling, not the film chip look */
  .caldock>button.v12-btn{background:#f4f8fb;border:1px solid var(--border);color:var(--primary-2);
    border-radius:9px;backdrop-filter:none;font-weight:700;font-size:.75rem}
  .caldock>button.v12-btn:hover{background:#e6eff7;border-color:#b9cbdb}
  .caldock>button.v12-btn.ok{background:#e2f7ea;border-color:#8ed3ab;color:#1c6b42}
  body.v12 .hintbar{padding:3px 8px;font-size:.7rem}
  body.v12 .landmark-status{max-height:none}
  body.v12 .v11-actions .v11-title{font-size:.86rem}
  .v12-count{font-size:.7rem;font-weight:700;color:var(--muted);background:#eef4f9;border:1px solid var(--border);
    border-radius:999px;padding:2px 8px;margin-left:auto}
  /* help sheet */
  .v12-help{position:fixed;inset:0 0 0 auto;width:min(460px,100%);background:var(--surface);z-index:80;
    transform:translateX(103%);transition:transform .24s ease;box-shadow:-18px 0 40px rgba(12,28,42,.22);
    display:flex;flex-direction:column}
  .v12-help.open{transform:none}
  .v12-help header{position:static;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 14px}
  .v12-help .hbody{overflow:auto;padding:14px 16px 26px;flex:1;font-size:.83rem;line-height:1.5;color:var(--text)}
  .v12-help h4{margin:16px 0 6px;font-size:.86rem;color:var(--primary-2)}
  .v12-help h4:first-child{margin-top:0}
  .v12-help ol,.v12-help ul{margin:0;padding-left:18px}
  .v12-help li{margin:3px 0}
  .v12-help .ic{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:6px;
    background:#eef4f9;border:1px solid var(--border);margin-right:6px;vertical-align:middle}
  .v12-help .ic svg{width:13px;height:13px;stroke:var(--primary-2);fill:none;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
  .v12-scrim{position:fixed;inset:0;background:rgba(10,24,36,.35);z-index:79;display:none}
  .v12-scrim.open{display:block}
  @media (max-width:900px){
    /* column flex must stretch, otherwise panels size to their max content */
    .container{align-items:stretch}
    body.v12 .left-panel{width:100%;max-width:100%}
    body.v12 .v11-top{flex-direction:column;align-items:stretch;gap:6px}
    body.v12 .v11-modes{flex:0 0 auto;width:100%}
    body.v12 .v11-modes button{flex:1 0 auto}
    body.v12 .v11-top .layerbar{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;width:100%}
    body.v12 .v11-top .layerbar::-webkit-scrollbar{display:none}
    .v12-bar{flex-wrap:nowrap;overflow-x:auto;overflow-y:visible}
    .v12-btn{width:36px;height:36px}
    .v12-btn svg{width:18px;height:18px}
    .v12-bar .zoomdock button{width:36px;height:36px}
    .v12-bar{gap:6px;padding:6px}
    .v12-readout{display:none}
    .v12-help{width:100%}
  }
</style>
<div class="v12-scrim" id="v12Scrim"></div>
<aside class="v12-help" id="v12Help" aria-hidden="true" aria-label="How to use this application">
  <header><strong style="font-size:.95rem">How to use this app</strong>
    <button class="btn secondary" id="v12HelpClose" type="button">Close</button></header>
  <div class="hbody" id="v12HelpBody"></div>
</aside>
<script>
document.addEventListener('DOMContentLoaded', function(){
  var $=function(id){return document.getElementById(id);};
  var left=document.querySelector('.left-panel'), wrap=document.querySelector('.viewer-wrap');
  if(!left||!wrap) return;
  document.body.classList.add('v12');

  var I={
    upload:'<svg viewBox="0 0 24 24"><path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5"/><path d="M4 16v2.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V16"/></svg>',
    place:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="1.8" fill="currentColor" stroke="none"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>',
    prev:'<svg viewBox="0 0 24 24"><path d="M14 6l-6 6 6 6"/></svg>',
    next:'<svg viewBox="0 0 24 24"><path d="M10 6l6 6-6 6"/></svg>',
    del:'<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13"/></svg>',
    done:'<svg viewBox="0 0 24 24"><path d="M4 12.5l5 5L20 6.5"/></svg>',
    clear:'<svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2"/><path d="M6 6l1 14h10l1-14"/><path d="M10 10v7M14 10v7"/></svg>',
    save:'<svg viewBox="0 0 24 24"><path d="M5 4h11l3 3v13H5z"/><path d="M8 4v6h7V4M8 20v-6h8v6"/></svg>',
    open:'<svg viewBox="0 0 24 24"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h4l2 2.5h7A1.5 1.5 0 0 1 19 9v8.5A1.5 1.5 0 0 1 17.5 19h-13A1.5 1.5 0 0 1 3 17.5z"/></svg>',
    all:'<svg viewBox="0 0 24 24"><path d="M2 12s3.8-6 10-6 10 6 10 6-3.8 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.6"/></svg>',
    none:'<svg viewBox="0 0 24 24"><path d="M4 4l16 16"/><path d="M2 12s3.8-6 10-6c1.7 0 3.2.4 4.5 1M22 12s-3.8 6-10 6c-1.7 0-3.2-.4-4.5-1"/></svg>',
    arc:'<svg viewBox="0 0 24 24"><path d="M4 19h16"/><path d="M4 19L16 5"/><path d="M9 19a7 7 0 0 0 1.8-4.4"/></svg>',
    film:'<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 15h18M8 4v16M16 4v16"/></svg>',
    profile:'<svg viewBox="0 0 24 24"><path d="M7 21c0-4 1-5 1-8 0-1-1-1.5-1-3a5 5 0 0 1 9.5-2.2c.6 1.3 1.3 2 1.9 2.6.4.4.3.9-.2 1.1l-1.4.6c.2 1.3-.2 2.2-1.3 2.4"/></svg>',
    nodes:'<svg viewBox="0 0 24 24"><circle cx="5" cy="18" r="2"/><circle cx="12" cy="7" r="2"/><circle cx="19" cy="16" r="2"/><path d="M6.6 16.6 10.6 8.6M13.6 8.4l4 6"/></svg>',
    finish:'<svg viewBox="0 0 24 24"><path d="M5 21V4M5 4h11l-2 3 2 3H5"/></svg>',
    region:'<svg viewBox="0 0 24 24"><path d="M4 8l6-4 10 5-3 9-9 2z"/><circle cx="4" cy="8" r="1.4" fill="currentColor" stroke="none"/><circle cx="10" cy="4" r="1.4" fill="currentColor" stroke="none"/><circle cx="20" cy="9" r="1.4" fill="currentColor" stroke="none"/></svg>',
    reset:'<svg viewBox="0 0 24 24"><path d="M4 10a8 8 0 1 1 .7 5"/><path d="M3 5v5h5"/></svg>',
    rot:'<svg viewBox="0 0 24 24"><path d="M12 4a8 8 0 1 1-7 4.2"/><path d="M4 3v5h5"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/></svg>',
    play:'<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12-7.5z"/></svg>',
    calc:'<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h2M12 12h2M16 12h.01M8 16h2M12 16h2M16 16h.01"/></svg>',
    print:'<svg viewBox="0 0 24 24"><path d="M7 9V3h10v6"/><rect x="4" y="9" width="16" height="7" rx="2"/><path d="M7 14h10v7H7z"/></svg>',
    exp:'<svg viewBox="0 0 24 24"><path d="M12 3v11m0-11l4 4m-4-4L8 7"/><path d="M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15"/></svg>',
    copy:'<svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg>',
    list:'<svg viewBox="0 0 24 24"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg>',
    help:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.6 9.2a2.5 2.5 0 1 1 3.4 2.4c-.7.3-1 .9-1 1.7"/><path d="M12 17h.01"/></svg>',
    ruler:'<svg viewBox="0 0 24 24"><path d="M3 14.5 14.5 3 21 9.5 9.5 21z"/><path d="M7.5 10 9 11.5M10 7.5l1.5 1.5M13 5l1.5 1.5M5 12.5 6.5 14"/></svg>'
  };

  /* ---------- command bar shell ---------------------------------------- */
  var bar=document.createElement('div'); bar.className='v12-bar';
  var topBar=document.querySelector('.v11-top');
  if(topBar && topBar.parentNode===left) left.insertBefore(bar, topBar.nextSibling);
  else left.insertBefore(bar, left.firstChild);

  var groups={};
  ['panel-lm','panel-tr','panel-vto','panel-rp'].forEach(function(p){
    var g=document.createElement('div'); g.className='v12-grp'; g.dataset.panel=p;
    groups[p]=g; bar.appendChild(g);
  });
  var spacer=document.createElement('div'); spacer.className='v12-spacer'; bar.appendChild(spacer);

  var readout=document.createElement('div'); readout.className='v12-readout';
  var pillCal=document.createElement('span'); pillCal.className='v12-pill warn'; pillCal.textContent='Not calibrated';
  var pillCtx=document.createElement('span'); pillCtx.className='v12-pill'; pillCtx.textContent='No film loaded';
  readout.appendChild(pillCal); readout.appendChild(pillCtx);
  bar.appendChild(readout);

  var sep=document.createElement('div'); sep.className='v12-sep'; bar.appendChild(sep);
  var zd=document.querySelector('.zoomdock'); if(zd) bar.appendChild(zd);

  /* ---------- proxy button factory ------------------------------------- */
  function srcOf(id){ return $(id); }
  function mkBtn(spec){
    var b=document.createElement('button'); b.type='button';
    b.className='v12-btn'+(spec.primary?' primary':'');
    b.innerHTML=I[spec.icon]+((spec.primary||spec.text)?'<span>'+spec.label+'</span>':'');
    b.setAttribute('aria-label',spec.label);
    b.dataset.tip=spec.label+' — '+spec.tip+(spec.key?'  ('+spec.key+')':'');
    b.setAttribute('data-tip', b.dataset.tip);
    b.addEventListener('click',function(e){
      e.preventDefault();
      if(b.hasAttribute('disabled')) return;
      if(spec.run){ spec.run(); return; }
      var src=srcOf(spec.src); if(!src) return;
      if(src.type==='checkbox'){ src.checked=!src.checked; src.dispatchEvent(new Event('change',{bubbles:true})); }
      else src.click();
      setTimeout(syncStates,0);
    });
    /* keep the tooltip inside the window */
    b.addEventListener('mouseenter',function(){
      b.classList.remove('tip-l','tip-r');
      var r=b.getBoundingClientRect(), half=118;
      if(r.left+r.width/2-half < 8) b.classList.add('tip-l');
      else if(r.left+r.width/2+half > window.innerWidth-8) b.classList.add('tip-r');
    });
    /* long-press shows the tooltip on touch */
    var t=null;
    b.addEventListener('touchstart',function(){ t=setTimeout(function(){ b.classList.add('tipopen'); },380); },{passive:true});
    ['touchend','touchcancel','touchmove'].forEach(function(ev){
      b.addEventListener(ev,function(){ clearTimeout(t); setTimeout(function(){ b.classList.remove('tipopen'); },1400); },{passive:true});
    });
    return b;
  }

  var SETS={
    'panel-lm':[
      {icon:'upload',label:'Load radiograph',tip:'Open a lateral cephalogram from this device',run:function(){ if($('fileInput')) $('fileInput').click(); }},
      {icon:'ruler',label:'Calibrate',text:true,tip:'Set the millimetre scale from two known points',run:function(){ if(window.__calpop) window.__calpop.toggle(); else { var c=$('calBtn'); if(c) c.click(); } }},
      {sep:true},
      {icon:'place',label:'Place landmarks',src:'placeTool',tip:'Arm placement, then click the film to plot the selected landmark',key:'toggle'},
      {icon:'prev',label:'Previous landmark',src:'prevLm',tip:'Select the previous landmark in the list',key:'['},
      {icon:'next',label:'Next landmark',src:'nextLm',tip:'Select the next landmark in the list',key:']'},
      {icon:'del',label:'Delete point',src:'delLm',tip:'Remove the currently selected landmark from the film'},
      {sep:true},
      {icon:'done',label:'Done plotting',src:'donePlot',tip:'Finish placement and draw the tracing',primary:true},
      {icon:'clear',label:'Clear all points',src:'clearAll',tip:'Remove every placed landmark from this case'},
      {icon:'save',label:'Save case',src:'saveSession',tip:'Download this case as an .inkd.json file'},
      {icon:'open',label:'Open saved case',tip:'Load a previously saved .inkd.json case',run:function(){ if($('loadSession')) $('loadSession').click(); }}
    ],
    'panel-tr':[
      {icon:'all',label:'Show all lines',src:'traceAll',tip:'Draw every plane and reference line'},
      {icon:'none',label:'Hide all lines',src:'traceNone',tip:'Hide every plane and reference line'},
      {sep:true},
      {icon:'arc',label:'Angle arcs',src:'showArcs',tip:'Show angle arcs with their measured values',toggle:true},
      {icon:'film',label:'Tracing only',src:'tracingOnly',tip:'Hide the radiograph and show the tracing alone',toggle:true}
    ],
    'panel-vto':[
      {icon:'profile',label:'Trace profile',src:'softDraw',tip:'Click along the soft-tissue profile from forehead to throat'},
      {icon:'nodes',label:'Edit nodes',src:'softEdit',tip:'Drag nodes and handles to reshape the silhouette'},
      {icon:'finish',label:'Finish silhouette',src:'softFinish',tip:'Commit the profile curve'},
      {icon:'clear',label:'Clear silhouette',src:'softClear',tip:'Delete the traced profile'},
      {sep:true},
      {icon:'region',label:'Draw region',src:'regionDraw',tip:'Outline a movable segment using the role chosen in the panel'},
      {icon:'rot',label:'Autorotation',src:'autoRot',tip:'Compute mandibular autorotation from maxillary impaction'},
      {icon:'reset',label:'Reset movements',src:'vtoReset',tip:'Return every region to its original position'},
      {sep:true},
      {icon:'play',label:'Compute VTO',src:'vtoCompute',tip:'Run the simulation and predict the profile',primary:true},
      {icon:'list',label:'VTO results',tip:'Open the movement and prediction tables',run:function(){ if(window.inkdOpenAnalysis) window.inkdOpenAnalysis(1); }}
    ],
    'panel-rp':[
      {icon:'calc',label:'Compute analysis',src:'computeBtn',tip:'Calculate every cephalometric parameter',primary:true},
      {icon:'list',label:'Full analysis',tip:'Open the complete analysis tables',run:function(){ if(window.inkdOpenAnalysis) window.inkdOpenAnalysis(0); }},
      {sep:true},
      {icon:'print',label:'Print / PDF',src:'printBtn',tip:'Choose what to print and export a PDF',need:'report'},
      {icon:'exp',label:'Export HTML',src:'exportHTML',tip:'Save a self-contained HTML report',need:'report'},
      {icon:'copy',label:'Copy report',src:'copyBtn',tip:'Copy the analysis to the clipboard as text',need:'report'}
    ]
  };

  var made=[];
  Object.keys(SETS).forEach(function(p){
    SETS[p].forEach(function(spec){
      if(spec.sep){ var s=document.createElement('div'); s.className='v12-sep'; groups[p].appendChild(s); return; }
      if(spec.src && !$(spec.src)) return;
      var b=mkBtn(spec); b._spec=spec; made.push(b); groups[p].appendChild(b);
      var src=spec.src && $(spec.src);
      if(src){ src.classList.add('v12-src'); var lab=src.closest && src.closest('label.toggle'); if(lab && spec.toggle) lab.classList.add('v12-src'); }
    });
  });
  /* the calibration control keeps its own slot in the Landmarks group */
  (function(){
    var dock=document.querySelector('.caldock');
    var btn=groups['panel-lm'].querySelector('.v12-btn[aria-label="Calibrate"]');
    if(!dock||!btn) return;
    btn.parentNode.insertBefore(dock, btn);
    dock.insertBefore(btn, dock.firstChild);
    btn._spec.run=function(){ if(window.__calpop) window.__calpop.toggle(); };
    if(window.__calsync) window.__calsync();
  })();

  /* the hidden file inputs must stay clickable */
  ['fileInput','loadSession'].forEach(function(id){ var e=$(id); if(e){ var l=e.closest('label.btn'); if(l) l.classList.add('v12-src'); } });
  var upWrap=$('fileInput') && $('fileInput').closest('.controls');
  if(upWrap) upWrap.classList.add('v12-src');

  /* ---------- help button ---------------------------------------------- */
  var helpBtn=mkBtn({icon:'help',label:'Help',tip:'How to navigate the application, module by module',
    run:function(){ openHelp(); }});
  bar.appendChild(document.createElement('div')).className='v12-sep';
  bar.appendChild(helpBtn);

  function ic(k){ return '<span class="ic">'+I[k]+'</span>'; }
  $('v12HelpBody').innerHTML =
    '<h4>The workflow</h4><ol>'+
      '<li><b>Landmarks</b> — load the radiograph, calibrate, plot the points.</li>'+
      '<li><b>Tracing</b> — choose which planes, lines and arcs are drawn.</li>'+
      '<li><b>VTO</b> — trace the profile, draw movable regions, move them, simulate.</li>'+
      '<li><b>Ceph report</b> — compute the analysis, then print, export or copy it.</li>'+
    '</ol>'+
    '<p class="mini-note">The bar above the film always shows the buttons for the module you are in, so nothing moves as you work. The right column always shows what has been plotted, what can be moved and what the numbers say.</p>'+
    '<h4>Landmarks module</h4><ul>'+
      '<li>'+ic('upload')+'Load a lateral cephalogram from this device.</li>'+
      '<li>'+ic('ruler')+'Calibrate: place Cal1 and Cal2 on a known distance, type it in millimetres, apply. The pill next to the buttons switches to the scale in px/mm.</li>'+
      '<li>'+ic('place')+'Arm placement, then click the film. It stays lit while placement is armed.</li>'+
      '<li>'+ic('prev')+ic('next')+'Step through the landmark list · '+ic('del')+'delete the selected point.</li>'+
      '<li>'+ic('done')+'Finish plotting and draw the tracing · '+ic('clear')+'clear every point.</li>'+
      '<li>'+ic('save')+ic('open')+'Save or reopen a case file. Everything stays on this device.</li>'+
    '</ul>'+
    '<h4>Tracing module</h4><ul>'+
      '<li>'+ic('all')+ic('none')+'Show or hide every line at once; individual lines toggle in the right column.</li>'+
      '<li>'+ic('arc')+'Angle arcs with values · '+ic('film')+'tracing only, film hidden.</li>'+
    '</ul>'+
    '<h4>VTO module</h4><ul>'+
      '<li>'+ic('profile')+'Trace the soft-tissue profile, '+ic('nodes')+'edit its nodes, '+ic('finish')+'finish it.</li>'+
      '<li>'+ic('region')+'Pick the role in the right column, then outline the segment; close it with Enter or a double-click.</li>'+
      '<li>Move each region with its sliders in the right column — the readout beside each slider shows the movement in millimetres.</li>'+
      '<li>'+ic('rot')+'Autorotation · '+ic('reset')+'reset all movements · '+ic('play')+'compute the simulation.</li>'+
    '</ul>'+
    '<h4>Ceph report module</h4><ul>'+
      '<li>'+ic('calc')+'Compute every parameter, '+ic('list')+'open the full tables.</li>'+
      '<li>'+ic('print')+'Print or PDF · '+ic('exp')+'export HTML · '+ic('copy')+'copy as text. These stay dimmed until the analysis has been computed.</li>'+
    '</ul>'+
    '<h4>Working on the film</h4><ul>'+
      '<li>Zoom, fit, pan, marquee zoom, undo and redo sit at the right end of the bar.</li>'+
      '<li>Wheel or pinch zooms at the cursor; Shift-drag or Space-drag pans; Ctrl/Cmd-drag moves a placed point.</li>'+
      '<li>Hold <b>H</b> to peek at the bare radiograph. Press <b>Esc</b> to cancel drawing.</li>'+
      '<li>Hover any button for a one-line explanation; on a touch screen press and hold it.</li>'+
    '</ul>';

  var help=$('v12Help'), scrim=$('v12Scrim');
  function openHelp(){ help.classList.add('open'); scrim.classList.add('open'); help.setAttribute('aria-hidden','false'); }
  function closeHelp(){ help.classList.remove('open'); scrim.classList.remove('open'); help.setAttribute('aria-hidden','true'); }
  $('v12HelpClose').addEventListener('click',closeHelp);
  scrim.addEventListener('click',closeHelp);
  document.addEventListener('keydown',function(e){ if(e.key==='Escape' && help.classList.contains('open')) closeHelp(); });

  /* ---------- live state + readouts ------------------------------------ */
  function reportReady(){
    var r=$('reportSection');
    return !!(r && r.textContent && r.textContent.trim().length>40);
  }
  function syncStates(){
    made.forEach(function(b){
      var s=b._spec, src=s.src && $(s.src);
      if(src){
        var pressed = src.type==='checkbox' ? src.checked
          : (src.getAttribute('aria-pressed')==='true' || /^●/.test((src.textContent||'').trim()));
        b.setAttribute('aria-pressed', pressed?'true':'false');
        if(src.disabled) b.setAttribute('disabled',''); else if(s.need!=='report') b.removeAttribute('disabled');
      }
      if(s.need==='report'){
        if(reportReady()){ b.removeAttribute('disabled'); b.setAttribute('data-tip', b.dataset.tip); }
        else { b.setAttribute('disabled',''); b.setAttribute('data-tip', s.label+' — compute the analysis first'); }
      }
    });
    /* calibration pill — engine state, never the status prose */
    var cs; try{ cs=window.__ceph.calState(); }catch(e){ cs={calibrated:false,hasPoints:false,pxPerMm:null}; }
    var calBarBtn = bar.querySelector('.v12-btn[aria-label="Calibrate"]');
    pillCal.className='v12-pill '+(cs.calibrated?'ok':'warn');
    pillCal.textContent = cs.calibrated ? 'Scale '+cs.pxPerMm.toFixed(2)+' px/mm' : 'Not calibrated';
    pillCal.setAttribute('title', cs.calibrated
      ? 'Calibrated at '+cs.pxPerMm.toFixed(3)+' px per mm'
      : (cs.hasPoints ? 'Cal1 and Cal2 are placed — enter the known distance in millimetres and apply'
                      : 'Place Cal1 and Cal2 on a known distance, then apply it in millimetres'));
    if(calBarBtn){
      var lb=calBarBtn.querySelector('span');
      if(lb) lb.textContent = cs.calibrated ? cs.pxPerMm.toFixed(2)+' px/mm' : 'Calibrate';
      calBarBtn.classList.toggle('ok', !!cs.calibrated);
    }
    /* context pill: film + progress + mode */
    var hasFilm = !!($('cephImage') && $('cephImage').getAttribute('href'));
    var prog=($('progressText')&&$('progressText').textContent||'').trim();
    var mode=($('modeChip')&&$('modeChip').textContent||'').split('—')[0].trim();
    var regions=document.querySelectorAll('#regionList .region-card, #regionList [data-region]').length;
    var parts=[];
    if(!hasFilm) parts.push('No film loaded'); else if(prog) parts.push(prog);
    if(mode) parts.push(mode);
    if(regions) parts.push(regions+' region'+(regions>1?'s':''));
    pillCtx.textContent=parts.join(' · ')||'Ready';
  }
  window.__v12sync=syncStates;
  ['calibInfo','progressText','modeChip','landmarkStatus','regionList','reportSection'].forEach(function(id){
    var e=$(id); if(e) new MutationObserver(syncStates).observe(e,{childList:true,characterData:true,subtree:true,attributes:true});
  });
  document.addEventListener('click',function(){ setTimeout(syncStates,60); },true);
  document.addEventListener('change',syncStates,true);
  setInterval(syncStates,1200);

  /* ---------- module switching ----------------------------------------- */
  function activePanel(){
    var a='panel-lm';
    document.querySelectorAll('.tabs button').forEach(function(t){
      if(t.getAttribute('aria-selected')==='true') a=t.dataset.panel;
    });
    return a;
  }
  function syncModule(){
    var a=activePanel();
    Object.keys(groups).forEach(function(p){ groups[p].classList.toggle('on', p===a); });
    bar.scrollLeft=0;
    document.dispatchEvent(new CustomEvent('ceph:module',{detail:a}));
  }
  var tabs=document.querySelector('.tabs');
  if(tabs) new MutationObserver(syncModule).observe(tabs,{subtree:true,attributes:true,attributeFilter:['aria-selected']});
  /* ---------- the right column reads as a workbench ---------------------- */
  (function(){
    var sel=$('landmarkStatus') && $('landmarkStatus').closest('.section');
    if(sel){
      sel.classList.add('open');
      var h=sel.querySelector('h3');
      if(h){
        var first=h.firstChild;
        if(first && first.nodeType===3) first.nodeValue=' Points placed ';
        var c=document.createElement('span'); c.className='v12-count'; h.appendChild(c);
        var upd=function(){
          var t=($('progressText')&&$('progressText').textContent||'').match(/(\d+)\s*\/\s*(\d+)/);
          c.textContent = t ? t[1]+' / '+t[2] : '0';
        };
        new MutationObserver(upd).observe($('progressText'),{childList:true,characterData:true,subtree:true});
        upd();
      }
    }
    var rl=$('regionList');
    if(rl){
      var rs=rl.closest('.section'), rh=rs&&rs.querySelector('h3');
      if(rh){
        var rc=document.createElement('span'); rc.className='v12-count'; rh.appendChild(rc);
        var rupd=function(){
          var n=rl.querySelectorAll('.region-card, [data-region], .regcard').length;
          rc.textContent = n ? n+' region'+(n>1?'s':'') : 'none yet';
        };
        new MutationObserver(rupd).observe(rl,{childList:true,subtree:true});
        rupd();
      }
    }
  })();

  syncModule(); syncStates();
});
</script>

<!-- ==========================================================================
     v13 · interaction layer — rich tooltips, one hotkey registry,
     consistent start/finish feedback, soft-tissue confidence strip
     ========================================================================== -->
<style>
  /* the v12 pseudo-element tooltip is superseded by the popover below */
  .v12-btn::after{content:none !important}

  #v13tip{position:fixed;z-index:2000;max-width:268px;background:#12293c;color:#fff;border-radius:10px;
    padding:8px 10px;box-shadow:0 12px 28px rgba(9,24,36,.34);font-size:.72rem;line-height:1.4;
    pointer-events:none;opacity:0;transform:translateY(-3px);transition:opacity .13s ease,transform .13s ease}
  #v13tip.show{opacity:1;transform:none}
  #v13tip .tname{font-weight:700;font-size:.76rem;display:flex;align-items:center;gap:7px;justify-content:space-between}
  #v13tip .tdesc{margin-top:3px;color:#cfe2f0;font-weight:400}
  #v13tip .tkey{flex:0 0 auto;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.28);
    border-radius:5px;padding:1px 6px;font-size:.66rem;font-weight:700;letter-spacing:.02em;white-space:nowrap}
  #v13tip .tstate{margin-top:4px;color:#ffd68a;font-weight:600}

  /* consistent procedure strip: every module starts and finishes the same way */
  .drawbar{align-items:center}
  .drawbar .v13-proc{display:inline-flex;align-items:center;gap:7px;font-weight:700;font-size:.73rem;
    color:#0d2233;background:#ffe9a8;border:1px solid #e8c96a;border-radius:999px;padding:3px 10px;margin-right:2px}
  .drawbar .v13-proc .dot{width:7px;height:7px;border-radius:50%;background:#d1811a;animation:v13pulse 1.25s ease-in-out infinite}
  @keyframes v13pulse{0%,100%{opacity:1}50%{opacity:.25}}

  /* soft-tissue prediction confidence */
  .v13-conf{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:6px}
  .v13-conf .c{font-size:.7rem;font-weight:600;border-radius:999px;padding:3px 9px;border:1px solid var(--border);
    background:#eef4f9;color:var(--muted)}
  .v13-conf .c.ok{background:#e2f7ea;border-color:#bfe6ce;color:#1f5136}
  .v13-conf .c.warn{background:#fdf0dd;border-color:#f0d5aa;color:#8a5b17}

  /* shortcut sheet */
  .v13-keys{display:grid;grid-template-columns:auto 1fr;gap:5px 10px;align-items:start;margin:0 0 4px}
  .v13-keys kbd{background:#eef4f9;border:1px solid var(--border);border-bottom-width:2px;border-radius:6px;
    padding:1px 6px;font-size:.7rem;font-weight:700;color:var(--primary-2);font-family:inherit;white-space:nowrap;justify-self:start}
  .v13-keys span{font-size:.78rem;color:var(--text)}
</style>
<script>
document.addEventListener('DOMContentLoaded', function(){
  var $=function(id){return document.getElementById(id);};

  /* ======================================================================
     A · one tooltip engine for every control
     ====================================================================== */
  var tip=document.createElement('div'); tip.id='v13tip'; tip.setAttribute('role','tooltip');
  document.body.appendChild(tip);
  var tipFor=null, tipTimer=null;

  function describe(el){
    var name=el.getAttribute('data-tname'), desc=el.getAttribute('data-tdesc'), key=el.getAttribute('data-tkey');
    if(!name){
      var raw=el.getAttribute('data-tip')||el.getAttribute('title')||el.getAttribute('aria-label')||(el.textContent||'').trim();
      if(!raw) return null;
      var m=raw.split(' — ');
      name=m.shift().trim(); desc=m.join(' — ').trim();
      var km=desc.match(/\s*\(([^)]{1,18})\)\s*$/);
      if(km){ key=km[1]; desc=desc.slice(0,km.index).trim(); }
    }
    return {name:name, desc:desc||'', key:key||'', off:el.hasAttribute('disabled')?(el.getAttribute('data-toff')||''):''};
  }
  function showTip(el){
    var d=describe(el); if(!d) return;
    tipFor=el;
    tip.innerHTML='<div class="tname"><span>'+d.name+'</span>'+(d.key?'<span class="tkey">'+d.key+'</span>':'')+'</div>'+
      (d.desc?'<div class="tdesc">'+d.desc+'</div>':'')+
      (d.off?'<div class="tstate">'+d.off+'</div>':'');
    tip.classList.add('show');
    var r=el.getBoundingClientRect(), t=tip.getBoundingClientRect();
    var x=r.left+r.width/2-t.width/2;
    x=Math.max(8, Math.min(x, window.innerWidth-t.width-8));
    var y=r.bottom+8;
    if(y+t.height>window.innerHeight-8) y=Math.max(8, r.top-t.height-8);
    tip.style.left=x+'px'; tip.style.top=y+'px';
  }
  function hideTip(){ tip.classList.remove('show'); tipFor=null; clearTimeout(tipTimer); }

  var TIP_SEL='.v12-btn,.zoomdock button,.v11-modes button,.layerbar button,.stateswitch button,'+
    '.drawbar button,.v11-secctl button,.rgtabs button,.rgctl .xbtn,.tabs button,.btn,label.btn,.keysbtn';
  document.addEventListener('pointerover',function(e){
    if(e.pointerType==='touch') return;
    var el=e.target.closest && e.target.closest(TIP_SEL);
    if(!el || el===tipFor) return;
    if(el.classList.contains('v12-src')) return;
    clearTimeout(tipTimer); tipTimer=setTimeout(function(){ showTip(el); },130);
  },true);
  document.addEventListener('pointerout',function(e){
    var el=e.target.closest && e.target.closest(TIP_SEL);
    if(el && el===tipFor) hideTip(); else clearTimeout(tipTimer);
  },true);
  document.addEventListener('focusin',function(e){
    var el=e.target.closest && e.target.closest(TIP_SEL);
    if(el) showTip(el);
  });
  ['focusout','click','scroll','wheel','keydown'].forEach(function(ev){
    document.addEventListener(ev,hideTip,true);
  });
  /* long-press on touch */
  var lp=null;
  document.addEventListener('touchstart',function(e){
    var el=e.target.closest && e.target.closest(TIP_SEL);
    if(!el) return;
    lp=setTimeout(function(){ showTip(el); setTimeout(hideTip,2200); },420);
  },{passive:true,capture:true});
  ['touchend','touchmove','touchcancel'].forEach(function(ev){
    document.addEventListener(ev,function(){ clearTimeout(lp); },{passive:true,capture:true});
  });

  /* native title tooltips would double up — fold them into the engine */
  function absorbTitles(root){
    (root||document).querySelectorAll('[title]').forEach(function(el){
      if(el.closest('.calpop')) return;
      if(!el.getAttribute('data-tip')) el.setAttribute('data-tip', el.getAttribute('title'));
      el.removeAttribute('title');
    });
  }

  /* explicit clinical descriptions for the controls that are not command-bar buttons */
  var TIPS={
    zdIn:['Zoom in','Magnify the film around the centre of the frame','+'],
    zdOut:['Zoom out','Widen the field of view','−'],
    zdReset:['Fit film','Reset zoom and pan so the whole radiograph fits the frame','0'],
    zdPan:['Pan','Drag the film to reposition it; Space or Shift-drag does the same at any time','Space'],
    zdUndo:['Undo','Step back through landmarks, silhouette nodes and region edits','Ctrl+Z'],
    zdRedo:['Redo','Re-apply the last undone step','Ctrl+Shift+Z'],
    zdMarq:['Marquee zoom','Drag a rectangle over the film to magnify exactly that area','Z'],
    keysBtn:['All shortcuts','Every key, grouped by module','?'],
    placeTool:['Place landmarks','Arm the film, then click to plot the landmark selected below','P'],
    prevLm:['Previous landmark','Step back one landmark in the plotting order','['],
    nextLm:['Next landmark','Step forward to the next unplaced landmark',']'],
    delLm:['Delete point','Remove the selected landmark from the film','Backspace'],
    donePlot:['Done plotting','Close placement and draw the tracing over the film'],
    clearAll:['Clear all','Remove every landmark, region and silhouette from this case'],
    saveSession:['Save case','Download the whole case, film included, as an .inkd.json file'],
    softDraw:['Trace profile','Click along the soft-tissue outline from forehead to throat, then Finish','T'],
    softEdit:['Edit nodes','Drag nodes and Bézier handles to reshape the silhouette','N'],
    softFinish:['Finish silhouette','Commit the profile curve and hide the editing nodes','Enter'],
    softClear:['Clear silhouette','Delete the traced soft-tissue outline'],
    regionDraw:['Draw region','Outline a bone or tooth segment; click the ringed first point or press Enter to close','R'],
    vtoReset:['Reset movements','Return every region to its original position, keeping the outlines'],
    vtoCompute:['Compute VTO','Run the soft-tissue simulation and recompute every parameter after treatment','V'],
    computeBtn:['Compute analysis','Calculate the full cephalometric parameter set','C'],
    exportHTML:['Export HTML','Save a self-contained report with the film, tracing, regions and VTO','X'],
    printBtn:['Print / PDF','Choose what to print and produce a PDF'],
    copyBtn:['Copy report','Copy the analysis to the clipboard as plain text'],
    drawClose:['Finish','Commit what you are drawing','Enter'],
    drawUndoPt:['Undo point','Remove the last point you placed','Backspace'],
    drawCancel:['Cancel','Discard this drawing and leave nothing behind','Esc'],
    softBand:['Transition length','How far a movement is allowed to fade out into neighbouring tissue'],
    autoRot:['Autorotation','Solve mandibular autorotation about the condyle from the maxillary vertical change'],
    ratioReset:['Restore ratios','Return every soft-tissue ratio to its published default']
  };
  /* command-bar proxies: give each one its real shortcut, and drop the
     placeholder keys the v12 spec carried */
  var BARKEYS={'Load radiograph':'L','Calibrate':'K','Place landmarks':'P','Previous landmark':'[',
    'Next landmark':']','Delete point':'Backspace','Done plotting':'','Trace profile':'T','Edit nodes':'N',
    'Finish silhouette':'Enter','Draw region':'R','Compute VTO':'V','Compute analysis':'C',
    'Export HTML':'X','Help':'?','Marquee zoom':'Z','Show all lines':'','Hide all lines':''};
  function applyBarTips(){
    document.querySelectorAll('.v12-btn').forEach(function(b){
      var raw=b.dataset.tip||''; if(!raw) return;
      if(b.hasAttribute('data-tname')) return;          // already described — never re-read a mutated tip
      var parts=raw.split(' — ');
      var name=parts.shift().trim(), desc=parts.join(' — ').trim();
      /* the bar rewrites data-tip for disabled buttons, so prefer the spec */
      if(b._spec){ name=b._spec.label||name; desc=b._spec.tip||desc; }
      desc=desc.replace(/\s*\([^)]{1,18}\)\s*$/,'').trim();
      b.setAttribute('data-tname',name);
      b.setAttribute('data-tdesc',desc);
      var k=BARKEYS[name];
      if(k) b.setAttribute('data-tkey',k); else b.removeAttribute('data-tkey');
    });
  }

  function applyTips(){
    Object.keys(TIPS).forEach(function(id){
      var e=$(id); if(!e) return;
      var t=TIPS[id];
      e.setAttribute('data-tname',t[0]); e.setAttribute('data-tdesc',t[1]);
      if(t[2]) e.setAttribute('data-tkey',t[2]);
      e.removeAttribute('title');
    });
    absorbTitles();
    applyBarTips();
  }
  applyTips();
  setTimeout(function(){
    applyTips();
    ['printBtn','exportHTML','copyBtn'].forEach(function(id){
      var src=$(id); if(!src) return;
      var b=document.querySelector('.v12-btn[aria-label="'+(src.textContent||'').trim()+'"]');
      });
    document.querySelectorAll('.v12-btn').forEach(function(b){
      if(/compute the analysis first/i.test(b.dataset.tip||''))
        b.setAttribute('data-toff','Compute the analysis first');
    });
  },700);

  /* ======================================================================
     B · one hotkey registry — also the source of the shortcut sheet
     ====================================================================== */
  function tabBtn(panel){ return document.querySelector('.tabs button[data-panel="'+panel+'"]'); }
  function barBtn(label){ return document.querySelector('.v12-btn[aria-label="'+label+'"]'); }
  function click(el){ if(el && !el.hasAttribute('disabled')) el.click(); }
  function activePanel(){
    var a='panel-lm';
    document.querySelectorAll('.tabs button').forEach(function(t){
      if(t.getAttribute('aria-selected')==='true') a=t.dataset.panel;
    });
    return a;
  }
  function stateBtn(st){ return document.querySelector('#stateSwitch button[data-state="'+st+'"]'); }

  var KEYS=[
    {g:'Modules', k:'1', d:'Landmarks module', run:function(){ click(tabBtn('panel-lm')); }},
    {g:'Modules', k:'2', d:'Tracing module',   run:function(){ click(tabBtn('panel-tr')); }},
    {g:'Modules', k:'3', d:'VTO module',       run:function(){ click(tabBtn('panel-vto')); }},
    {g:'Modules', k:'4', d:'Ceph report module',    run:function(){ click(tabBtn('panel-rp')); }},
    {g:'Modules', k:'?', d:'Open this shortcut sheet', run:function(){ click(barBtn('Help')); }},

    {g:'Landmarks', k:'L', d:'Load a radiograph', run:function(){ click(barBtn('Load radiograph')); }},
    {g:'Landmarks', k:'K', d:'Calibration popover', run:function(){ click(barBtn('Calibrate')); }},
    {g:'Landmarks', k:'P', d:'Arm / disarm landmark placement', run:function(){ click($('placeTool')); }},
    {g:'Landmarks', k:'[', d:'Previous landmark', run:function(){ click($('prevLm')); }},
    {g:'Landmarks', k:']', d:'Next landmark', run:function(){ click($('nextLm')); }},
    {g:'Landmarks', k:'Backspace', d:'Delete the selected landmark, or the last drafted point', passive:true},
    {g:'Landmarks', k:'← ↑ → ↓', d:'Nudge the selection 0.5 mm — with Shift, 5 mm', passive:true},

    {g:'VTO', k:'T', d:'Trace the soft-tissue profile', run:function(){ click($('softDraw')); }},
    {g:'VTO', k:'N', d:'Edit silhouette nodes', run:function(){ click($('softEdit')); }},
    {g:'VTO', k:'R', d:'Draw a movable region', run:function(){ click($('regionDraw')); }},
    {g:'VTO', k:'V', d:'Compute the VTO', run:function(){ click($('vtoCompute')); }},
    {g:'VTO', k:'B', d:'Show the film before treatment', run:function(){ click(stateBtn('before')); }},
    {g:'VTO', k:'A', d:'Show the predicted result', run:function(){ click(stateBtn('after')); }},
    {g:'VTO', k:'O', d:'Overlay before and after', run:function(){ click(stateBtn('overlay')); }},

    {g:'Ceph report', k:'C', d:'Compute the full analysis', run:function(){ click($('computeBtn')); }},
    {g:'Ceph report', k:'X', d:'Export the HTML report', run:function(){ click($('exportHTML')); }},

    {g:'Everywhere', k:'Enter', d:'Finish the thing you are drawing', passive:true},
    {g:'Everywhere', k:'Esc',   d:'Cancel drawing or leave edit mode', passive:true},
    {g:'Everywhere', k:'H',     d:'Hold to peek at the bare radiograph', passive:true},
    {g:'Everywhere', k:'Space', d:'Hold to pan the film', passive:true},
    {g:'Everywhere', k:'Z',     d:'Marquee zoom', passive:true},
    {g:'Everywhere', k:'0',     d:'Fit the film to the frame', passive:true},
    {g:'Everywhere', k:'+ / −', d:'Zoom in and out', run:null, passive:true},
    {g:'Everywhere', k:'Ctrl+Z / Ctrl+Shift+Z', d:'Undo / redo', passive:true},
    {g:'Everywhere', k:'Ctrl-drag', d:'Grab and move the nearest placed point', passive:true}
  ];

  function typing(e){
    var t=e.target;
    if(!t) return false;
    return /input|select|textarea/i.test(t.tagName) || t.isContentEditable || e.isComposing;
  }
  /* keys that only make sense while something is being drawn stay with the
     module handlers; this registry owns the module-level commands only */
  document.addEventListener('keydown',function(e){
    if(typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    if(e.key==='?' || (e.key==='/' && e.shiftKey)){ e.preventDefault(); click(barBtn('Help')); return; }
    var k=e.key.length===1 ? e.key.toUpperCase() : e.key;
    for(var i=0;i<KEYS.length;i++){
      if(KEYS[i].k===k && KEYS[i].run){ e.preventDefault(); KEYS[i].run(); return; }
    }
  });

  /* arrow keys keep working on whatever is selected, in every module */
  document.addEventListener('keydown',function(e){
    if(typing(e) || e.ctrlKey || e.metaKey) return;
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].indexOf(e.key)<0) return;
    if(document.body.classList.contains('lm-locked')===false) return;   // landmark tool owns the arrows
    var ctl=document.querySelector('.rgctl'); if(!ctl) return;
    var fx=ctl.querySelector('input[data-n="dx"]'), fy=ctl.querySelector('input[data-n="dy"]');
    if(!fx||!fy) return;
    var step=e.shiftKey?1:0.1, f=null, d=0;
    if(e.key==='ArrowRight'){ f=fx; d=step; } else if(e.key==='ArrowLeft'){ f=fx; d=-step; }
    else if(e.key==='ArrowDown'){ f=fy; d=step; } else { f=fy; d=-step; }
    e.preventDefault();
    f.value=(Math.round(((parseFloat(f.value)||0)+d)*10)/10).toFixed(1);
    f.dispatchEvent(new Event('change',{bubbles:true}));
  },true);

  /* ======================================================================
     C · consistent start / finish feedback
     ====================================================================== */
  var proc=document.createElement('span'); proc.className='v13-proc';
  proc.innerHTML='<span class="dot"></span><span class="lbl">Drawing</span>';
  var bar=$('drawBar');
  if(bar) bar.insertBefore(proc, bar.firstChild);
  var MODE_LABEL={place:'Placing landmarks', soft:'Tracing profile', softedit:'Editing nodes', region:'Drawing region'};
  function syncProc(){
    var chip=$('modeChip'); if(!chip) return;
    var txt=(chip.textContent||'').trim();
    var m=/plac/i.test(txt)?'place':/trac/i.test(txt)?'soft':/edit/i.test(txt)?'softedit':/draw|region|polygon/i.test(txt)?'region':'';
    proc.querySelector('.lbl').textContent = MODE_LABEL[m] || txt.split('—')[0].trim() || 'In progress';
  }
  if($('modeChip')) new MutationObserver(syncProc).observe($('modeChip'),{childList:true,characterData:true,subtree:true});
  syncProc();

  /* ======================================================================
     D · soft-tissue prediction confidence strip
     ====================================================================== */
  var conf=document.createElement('div'); conf.className='v13-conf'; conf.id='v13Conf';
  var legend=$('legendBar');
  if(legend && legend.parentNode) legend.parentNode.insertBefore(conf, legend.nextSibling);
  var CORE=['Pn','Cm','Sn','UL','LL','Si',"Pog'"];
  var EXTRA=["A'",'Sto',"Gn'","Me'",'C'];
  function chip(cls,txt,name,desc){
    var c=document.createElement('span'); c.className='c '+cls; c.textContent=txt;
    c.setAttribute('data-tname',name); c.setAttribute('data-tdesc',desc);
    return c;
  }
  function syncConf(){
    if(!window.__ceph || !window.__ceph.simulate) return;
    conf.innerHTML='';
    var sim;
    try{ sim=window.__ceph.simulate(); }catch(_){ return; }
    var nodes = window.__ceph.softNodes ? window.__ceph.softNodes() : [];
    var regions = window.__ceph.regions ? window.__ceph.regions() : [];
    var moved = regions.filter(function(r){ return r.dx||r.dy||r.rot; });
    if(!moved.length && !nodes.length){ conf.style.display='none'; return; }
    conf.style.display='flex';
    var bound = (sim.zones||[]).length;
    var missingCore = CORE.filter(function(k){ return !sim.points[k]; });
    var missingExtra = EXTRA.filter(function(k){ return !sim.points[k]; });
    conf.appendChild(chip(bound?'ok':'warn', bound+' anchor'+(bound===1?'':'s')+' bound',
      'Prediction anchors','Soft-tissue landmarks currently steering the silhouette. Each one holds its own zone, so unmoved tissue stays still.'));
    conf.appendChild(chip(nodes.length?'ok':'warn', nodes.length?nodes.length+' outline nodes':'No profile traced',
      'Soft-tissue outline','The traced silhouette that the prediction deforms. Without it only the bound landmarks move.'));
    if(missingCore.length)
      conf.appendChild(chip('warn','Missing '+missingCore.join(', '),
        'Required anchors missing','These points carry the published ratios — the prediction cannot respond where they are absent.'));
    if(missingExtra.length)
      conf.appendChild(chip('', 'Optional: '+missingExtra.join(', '),
        'Optional anchors','Placing these sharpens the contour: A′ and Sto smooth the lip base, Gn′, Me′ and C taper the chin into the submental curve and throat.'));
    var big = moved.filter(function(r){ return Math.abs(r.dx)>7 || Math.abs(r.dy)>6; });
    conf.appendChild(chip(big.length?'warn':'ok', big.length?'Outside validated range':'Within validated range',
      'Ratio validity','The published soft-tissue ratios were derived for roughly ±7 mm sagittal and ±6 mm vertical movement. Beyond that the response is non-linear and the prediction is indicative only.'));
  }
  window.inkdSyncConfidence=syncConf;
  document.addEventListener('click',function(){ setTimeout(syncConf,120); },true);
  document.addEventListener('change',function(){ setTimeout(syncConf,120); },true);
  setTimeout(syncConf,400);

  /* ======================================================================
     E · shortcut sheet generated from the registry
     ====================================================================== */
  var body=$('v12HelpBody');
  if(body){
    var groups={}, order=[];
    KEYS.forEach(function(x){ if(!groups[x.g]){ groups[x.g]=[]; order.push(x.g); } groups[x.g].push(x); });
    var html='<h4>Keyboard shortcuts</h4>';
    order.forEach(function(g){
      html+='<p class="mini-note" style="margin:10px 0 4px"><b>'+g+'</b></p><div class="v13-keys">'+
        groups[g].map(function(x){ return '<kbd>'+x.k+'</kbd><span>'+x.d+'</span>'; }).join('')+'</div>';
    });
    html+='<h4>How the soft-tissue prediction works</h4>'+
      '<p style="margin:0 0 6px">Region movement is a rigid transform of the film. The profile is <em>derived</em> from it: each bound '+
      'soft-tissue landmark moves by its published ratio along the anteroposterior axis, and the silhouette between anchors is '+
      'interpolated with a monotone cubic, so the response is continuous everywhere and can never overshoot. Unmoved anchors '+
      'actively hold their tissue still, and stiff zones — the cartilaginous nose, the tethered neck — keep the transition inside '+
      'the compliant tissue next to them. Place A′, Sto, Gn′, Me′ and the cervical point for the smoothest chin and lip-base contours.</p>'+
      '<p class="mini-note">Every VTO is a planning approximation, not a guarantee of the surgical or orthodontic result.</p>';
    var extra=document.createElement('div'); extra.innerHTML=html; body.appendChild(extra);
  }

  /* newly built controls (region cards) need their titles absorbed too */
  var rl=$('regionList');
  if(rl) new MutationObserver(function(){ absorbTitles(rl); }).observe(rl,{childList:true,subtree:true});
});


/* ==========================================================================
   ENHANCEMENT LAYER
   ==========================================================================
   Separate script, so it reaches the analysis engine through window.INKD
   rather than assuming shared scope. Adds: population norm packs, an editable
   clinic norm set, and a parameter reference sheet. */
const K = window.INKD;

/* ---- Custom clinic norm editor ---------------------------------------- */
function openNormEditor(){
  if(!K) return;
  const cur = K.customNorms();
  let rows='';
  K.SECTIONS.forEach(sec=>{
    rows += `<tr><td colspan="4" style="background:#eef4fa;font-weight:700;padding:6px 8px">${sec.title}</td></tr>`;
    sec.rows.forEach(r=>{
      const o = cur[r.key]||{};
      const esc = t => String(t).replace(/"/g,'&quot;');
      rows += `<tr data-k="${r.key}">
        <td style="padding:4px 8px">${r.name}<div style="font-size:11px;color:#5a6b7a">default ${r.normTxt}</div></td>
        <td style="padding:4px 4px"><input data-f="normTxt" value="${esc(o.normTxt||'')}" placeholder="${esc(r.normTxt)}" style="width:104px;padding:4px 6px"></td>
        <td style="padding:4px 4px"><input data-f="lo" type="number" step="0.1" value="${o.lo??''}" placeholder="${r.lo}" style="width:72px;padding:4px 6px"></td>
        <td style="padding:4px 4px"><input data-f="hi" type="number" step="0.1" value="${o.hi??''}" placeholder="${r.hi}" style="width:72px;padding:4px 6px"></td></tr>`;
    });
  });
  const m=document.createElement('div');
  m.className='modal'; m.style.display='flex';
  m.innerHTML = `<div class="box" style="max-width:780px">
    <h3>Custom clinic norms</h3>
    <div class="mini-note" style="margin-bottom:8px">Enter the mean/range text and the lower and upper limits your own population data supports. Leave a row blank to keep the composite default. Values stay on this device and the report always names the pack that produced it.</div>
    <div style="max-height:54vh;overflow:auto;border:1px solid #d8e5f0;border-radius:10px">
      <table style="width:100%;border-collapse:collapse;font-size:12.5px">
        <thead><tr style="position:sticky;top:0;background:#fff;z-index:1">
          <th style="text-align:left;padding:6px 8px">Parameter</th><th style="padding:6px 4px">Norm text</th>
          <th style="padding:6px 4px">Lower</th><th style="padding:6px 4px">Upper</th></tr></thead>
        <tbody>${rows}</tbody></table></div>
    <div class="button-row" style="margin-top:10px">
      <button class="btn success" data-a="save">Save clinic norms</button>
      <button class="btn secondary" data-a="clear">Clear all</button>
      <button class="btn ghost" data-a="close">Cancel</button>
    </div></div>`;
  document.body.appendChild(m);
  const close=()=>m.remove();
  m.addEventListener('click', ev=>{
    const a = ev.target.getAttribute && ev.target.getAttribute('data-a');
    if(!a){ if(ev.target===m) close(); return; }
    if(a==='close') return close();
    if(a==='clear'){ K.saveCustomNorms({}); K.normPack='custom'; syncPackSel(); return close(); }
    const out={};
    m.querySelectorAll('tr[data-k]').forEach(tr=>{
      const key=tr.getAttribute('data-k'), o={};
      tr.querySelectorAll('input').forEach(i=>{
        const v=i.value.trim();
        if(v!=='') o[i.getAttribute('data-f')] = (i.type==='number') ? +v : v;
      });
      if(Object.keys(o).length) out[key]=o;
    });
    K.saveCustomNorms(out); K.normPack='custom'; syncPackSel(); close();
  });
}
function syncPackSel(){ const el=document.getElementById('normPackSel'); if(el && K) el.value=K.normPack; }

/* ---- Parameter reference sheet ---------------------------------------- */
function openParameterSheet(){
  if(!K) return;
  let rows='';
  K.SECTIONS.forEach(sec=>{
    rows += `<tr><td colspan="4" style="background:#eef4fa;font-weight:700;padding:6px 8px">${sec.title}</td></tr>`;
    sec.rows.forEach(raw=>{
      const r=K.eff(raw);
      const unit = r.unit==='mm' ? ' mm' : r.unit==='%' ? ' %' : '\u00b0';
      rows += `<tr><td style="padding:5px 8px">${r.name}</td>
        <td style="padding:5px 6px;color:#5a6b7a">${r.analysis}</td>
        <td style="padding:5px 6px;white-space:nowrap">${r.normTxt}${unit}${r._adj?' <span class="normadj">pack</span>':''}</td>
        <td style="padding:5px 6px;white-space:nowrap;color:#5a6b7a">${r.lo} to ${r.hi}</td></tr>`;
    });
  });
  const m=document.createElement('div');
  m.className='modal'; m.style.display='flex';
  m.innerHTML = `<div class="box" style="max-width:780px">
    <h3>Parameter reference</h3>
    <div class="mini-note" style="margin-bottom:8px">Every parameter the analysis computes, its source analysis, and the band it is judged against under the norm pack currently selected.</div>
    <div style="max-height:56vh;overflow:auto;border:1px solid #d8e5f0;border-radius:10px">
      <table style="width:100%;border-collapse:collapse;font-size:12.5px">
        <thead><tr style="position:sticky;top:0;background:#fff;z-index:1">
          <th style="text-align:left;padding:6px 8px">Parameter</th><th style="text-align:left;padding:6px 6px">Analysis</th>
          <th style="text-align:left;padding:6px 6px">Norm</th><th style="text-align:left;padding:6px 6px">Band</th></tr></thead>
        <tbody>${rows}</tbody></table></div>
    <div class="button-row" style="margin-top:10px"><button class="btn secondary" data-a="close">Close</button></div></div>`;
  document.body.appendChild(m);
  m.addEventListener('click', ev=>{
    if(ev.target===m || (ev.target.getAttribute && ev.target.getAttribute('data-a')==='close')) m.remove();
  });
}

/* ---- VTO caveat hardening --------------------------------------------- */
function patchVtoHTML(html){
  return html.replace(
    'A VTO is a planning approximation, not a prediction of the individual outcome.',
    'A VTO is a planning approximation, not a patient-specific prediction. Use it to compare strategies rather than to promise an outcome; the same caution applies to every printed and exported copy.');
}
if(K){
  const originalBuildVTOHTML = K.buildVTOHTML;
  K.buildVTOHTML = function(){ return patchVtoHTML(originalBuildVTOHTML()); };
}

/* ---- Norm pack controls, mounted next to the report they govern -------- */
function initEnhancements(){
  if(!K || document.getElementById('normPackSel')) return;
  const rs = document.getElementById('reportSection');
  if(!rs || !rs.parentNode) return;
  const bar = document.createElement('div');
  bar.className = 'normbar';
  bar.innerHTML = `
    <label>Norm pack
      <select id="normPackSel">
        <option value="default">Composite default</option>
        <option value="adult_male">Adult male</option>
        <option value="adult_female">Adult female</option>
        <option value="custom">Custom clinic</option>
      </select>
    </label>
    <button class="btn ghost" id="normEditBtn" type="button">Edit clinic norms</button>
    <button class="btn ghost" id="paramRefBtn" type="button">Parameter reference</button>
    <div class="normnote" id="normNote"></div>`;
  rs.parentNode.insertBefore(bar, rs);
  const note = () => { const n=document.getElementById('normNote'); if(n) n.textContent = K.packMeta().note; };
  document.getElementById('normPackSel').addEventListener('change', e=>{ K.normPack = e.target.value; note(); });
  document.getElementById('normEditBtn').addEventListener('click', openNormEditor);
  document.getElementById('paramRefBtn').addEventListener('click', openParameterSheet);
  syncPackSel(); note();
}
document.addEventListener('DOMContentLoaded', initEnhancements);
if(document.readyState!=='loading') initEnhancements();

</script>


<style>
  /* ==========================================================================
     v17 — INTERACTION DETAIL LAYER
     Loaded last so it settles the cascade. No clinical maths is touched.
     ========================================================================== */

  /* ---- the armed landmark, named and defined where the eye already is ---- */
  .modechip{max-width:min(560px,100%);display:inline-flex;flex-wrap:wrap;align-items:baseline;gap:0 6px;text-align:left}
  .modechip .chipdef{flex:1 1 100%;font-weight:500;opacity:.82;font-size:.68rem;line-height:1.35;margin-top:2px}

  /* ---- sub-pixel nudge for touch, where arrow keys do not exist --------- */
  .nudgepad{position:absolute;right:18px;bottom:calc(104px + env(safe-area-inset-bottom,0px));
    display:none;grid-template-columns:repeat(3,38px);grid-template-rows:repeat(3,38px);
    gap:4px;z-index:13}
  .nudgepad.show{display:grid}
  .nudgepad button{border-radius:10px;border:1px solid rgba(255,255,255,.25);
    background:rgba(12,26,38,.72);color:#fff;font-size:.78rem;font-weight:700;cursor:pointer;
    -webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px);padding:0}
  .nudgepad button:active{background:rgba(12,26,38,.95)}
  .nudgepad button[aria-pressed=true]{background:var(--ok,#1d9e75);border-color:transparent}
  .nudgepad button[data-n="0,-1"]{grid-area:1/2} .nudgepad button[data-n="-1,0"]{grid-area:2/1}
  .nudgepad #nudgeCoarse{grid-area:2/2}
  .nudgepad button[data-n="1,0"]{grid-area:2/3}  .nudgepad button[data-n="0,1"]{grid-area:3/2}
  /* the zoom cluster steps aside while the pad is on screen */
  .zoomdock{bottom:calc(104px + env(safe-area-inset-bottom,0px))}
  .zoomdock:has(~ .nudgepad.show){right:74px}

  /* ---- notched phones: nothing hides under the home indicator ----------- */
  @media (max-width:900px){
    .right-panel{padding-bottom:calc(16px + env(safe-area-inset-bottom,0px))}
    .drawbar{bottom:calc(12px + env(safe-area-inset-bottom,0px))}
  }

  /* ---- coarse pointers get real touch targets -------------------------- */
  @media (pointer:coarse){
    .btn,.tabs button,.stagebar button,.v11-modes button,.v12-btn{min-height:44px}
    .layerbar button{min-height:40px;padding:8px 12px}
    .zoomdock button,.nudgepad button{width:44px;height:44px}
    .nudgepad{grid-template-columns:repeat(3,44px);grid-template-rows:repeat(3,44px)}
    .lm-row{min-height:40px}
    input[type=text],input[type=number],select,textarea{min-height:42px;font-size:16px}
  }

  /* ---- short laptop screens: give the film back its vertical space ------ */
  @media (min-width:901px) and (max-height:800px){
    header{padding:7px 16px}
    header h1{font-size:.95rem}
    header .byline{display:none}
    .container{height:calc(100vh - 46px);height:calc(100dvh - 46px)}
  }

  /* ---- respect the system motion preference ---------------------------- */
  @media (prefers-reduced-motion: reduce){
    *,*::before,*::after{animation-duration:.001ms!important;animation-iteration-count:1!important;
      transition-duration:.001ms!important;scroll-behavior:auto!important}
  }

  /* ---- visible keyboard focus on every interactive control ------------- */
  .btn:focus-visible,button:focus-visible,select:focus-visible,input:focus-visible,
  textarea:focus-visible,.lm-row:focus-visible{
    outline:2px solid var(--brand-dark,#1d5b85);outline-offset:2px;border-radius:9px}

  /* ---- the canvas should never fight the browser for the gesture ------- */
  #cephSvg{touch-action:none}
</style>

<style>
  .visbtn{position:relative}
  .vispop{position:fixed;z-index:9600;min-width:268px;max-width:min(340px,calc(100vw - 20px));
    padding:13px 14px;border-radius:14px;
    background:var(--surface,#fff);border:1px solid var(--border,#d8e5f0);
    box-shadow:0 22px 54px rgba(16,36,52,.26);display:none}
  .visback{position:fixed;inset:0;z-index:9599;background:transparent;display:none}
  .visback.show{display:block}
  .vispop.show{display:block}
  .vispop h5{margin:0 0 8px;font-size:.78rem;font-weight:700;color:var(--muted)}
  .visrow{display:grid;grid-template-columns:104px 1fr 40px;align-items:center;gap:9px;margin-bottom:9px}
  .visrow label{font-size:.75rem;font-weight:600;display:flex;align-items:center;gap:6px;line-height:1.2}
  .visrow input[type=checkbox]{width:auto;flex:none;margin:0}
  .visrow input[type=range]{width:100%}
  .visrow output{font-size:.7rem;color:var(--muted);text-align:right;font-variant-numeric:tabular-nums}
  .visrow.off label{opacity:.45}
  .visfoot{display:flex;gap:6px;margin-top:9px}
  .visfoot button{flex:1;padding:8px 6px;border-radius:9px;border:1px solid var(--border,#d8e5f0);
    background:#fff;font-size:.72rem;font-weight:600;cursor:pointer}
  @media (pointer:coarse){ .visfoot button{min-height:44px} .visrow{grid-template-columns:110px 1fr 40px} }
</style>
<script>
/* ==========================================================================
   v19 — SHARED VISIBILITY CONTROL
   ==========================================================================
   Per-layer opacity was previously reachable only from the photograph panel,
   which is exactly the module where you most need to see through a layer to
   plot under it. This exposes the same controls from the layer bar, so both
   modules share one visibility model. Works purely on layer <g> elements, so
   it needs nothing from the analysis closure. */
document.addEventListener('DOMContentLoaded', function(){
  var bar = document.getElementById('layerBar');
  if(!bar || document.getElementById('visPop')) return;

  var LAYERS = [
    {id:'imageLayer', label:'Radiograph',  v:100},
    {id:'photoLayer', label:'Photograph',  v:62, mirror:'phOpPhoto'},
    {id:'traceLayer', label:'Tracing, planes, arcs', v:100, mirror:'phOpTrace'},
    {id:'vtoLayer',   label:'VTO',         v:100, mirror:'phOpVto'},
    {id:'markerLayer',label:'Points and labels', v:100}
  ];

  var wrap = document.createElement('span');
  wrap.className = 'visbtn';
  var btn = document.createElement('button');
  btn.type='button'; btn.textContent='Visibility'; btn.setAttribute('aria-expanded','false');
  var pop = document.createElement('div');
  pop.className='vispop'; pop.id='visPop';
  pop.innerHTML = '<h5>Layer opacity</h5>' + LAYERS.map(function(L){
    return '<div class="visrow" data-l="'+L.id+'">'+
      '<label><input type="checkbox" checked data-on> '+L.label+'</label>'+
      '<input type="range" min="0" max="100" value="'+L.v+'" data-op>'+
      '<output>'+L.v+'%</output></div>';
  }).join('') + '<div class="visfoot">'+
      '<button type="button" data-a="film">Film only</button>'+
      '<button type="button" data-a="trace">Tracing only</button>'+
      '<button type="button" data-a="reset">Reset</button></div>';
  var back = document.createElement('div'); back.className='visback';
  wrap.appendChild(btn); bar.appendChild(wrap);
  document.body.appendChild(back); document.body.appendChild(pop);

  function apply(id, on, v){
    var el = document.getElementById(id);
    if(!el) return;
    el.setAttribute('opacity', on ? (v/100) : 0);
    el.style.pointerEvents = (on && v>0) ? '' : 'none';
    var L = LAYERS.filter(function(x){return x.id===id;})[0];
    if(L && L.mirror){
      var m = document.getElementById(L.mirror);
      if(m && +m.value !== v){ m.value = v; m.dispatchEvent(new Event('input',{bubbles:true})); }
    }
  }
  function rowOf(id){ return pop.querySelector('.visrow[data-l="'+id+'"]'); }
  function sync(id){
    var r = rowOf(id); if(!r) return;
    var on = r.querySelector('[data-on]').checked, v = +r.querySelector('[data-op]').value;
    r.classList.toggle('off', !on);
    r.querySelector('output').textContent = v + '%';
    apply(id, on, v);
  }
  function setRow(id, on, v){
    var r = rowOf(id); if(!r) return;
    if(on !== null) r.querySelector('[data-on]').checked = on;
    if(v !== null) r.querySelector('[data-op]').value = v;
    sync(id);
  }

  pop.addEventListener('input', function(e){
    var r = e.target.closest('.visrow'); if(r) sync(r.dataset.l);
  });
  pop.addEventListener('change', function(e){
    var r = e.target.closest('.visrow'); if(r) sync(r.dataset.l);
  });
  pop.addEventListener('click', function(e){
    var a = e.target.getAttribute && e.target.getAttribute('data-a'); if(!a) return;
    if(a==='film'){  setRow('imageLayer',true,100); setRow('photoLayer',false,62);
                     setRow('traceLayer',false,100); setRow('vtoLayer',false,100); setRow('markerLayer',true,100); }
    if(a==='trace'){ setRow('imageLayer',false,100); setRow('photoLayer',false,62);
                     setRow('traceLayer',true,100); setRow('vtoLayer',true,100); setRow('markerLayer',true,100); }
    if(a==='reset'){ LAYERS.forEach(function(L){ setRow(L.id,true,L.v); }); }
  });

  /* photograph panel and layer bar stay in step in both directions */
  LAYERS.forEach(function(L){
    if(!L.mirror) return;
    var m = document.getElementById(L.mirror);
    if(m) m.addEventListener('input', function(){
      var r = rowOf(L.id); if(!r) return;
      if(+r.querySelector('[data-op]').value === +m.value) return;
      r.querySelector('[data-op]').value = m.value;
      r.querySelector('output').textContent = m.value + '%';
      r.classList.toggle('off', !r.querySelector('[data-on]').checked);
    });
  });

  /* fixed positioning against the trigger, clamped to the viewport, so no
     scrolling or overflow ancestor can clip or bury the card */
  function place(){
    var b = btn.getBoundingClientRect();
    pop.style.left = '0px'; pop.style.top = '0px';
    var w = pop.offsetWidth, h = pop.offsetHeight, m = 10;
    var left = Math.min(Math.max(m, b.left), window.innerWidth  - w - m);
    var top  = b.bottom + 8;
    if(top + h > window.innerHeight - m) top = Math.max(m, b.top - h - 8);
    pop.style.left = left + 'px'; pop.style.top = top + 'px';
  }
  function close(){
    pop.classList.remove('show'); back.classList.remove('show');
    btn.setAttribute('aria-expanded','false');
  }
  btn.addEventListener('click', function(e){
    e.stopPropagation();
    if(pop.classList.contains('show')) return close();
    pop.classList.add('show'); back.classList.add('show');
    btn.setAttribute('aria-expanded','true');
    place();
  });
  back.addEventListener('click', close);
  window.addEventListener('resize', function(){ if(pop.classList.contains('show')) place(); });
  window.addEventListener('scroll', function(){ if(pop.classList.contains('show')) place(); }, true);
  document.addEventListener('keydown', function(e){ if(e.key==='Escape') close(); });

  LAYERS.forEach(function(L){ sync(L.id); });
});
</script>

<style>
  /* ==========================================================================
     v21 — VTO COMPARISON DOCK
     ========================================================================== */
  .vtodock{position:absolute;left:50%;transform:translateX(-50%);
    bottom:calc(18px + env(safe-area-inset-bottom,0px));z-index:16;
    display:none;align-items:center;gap:10px;padding:8px 10px;border-radius:15px;
    background:rgba(10,24,36,.80);border:1px solid rgba(255,255,255,.18);
    box-shadow:0 14px 38px rgba(6,16,26,.42);
    -webkit-backdrop-filter:blur(9px);backdrop-filter:blur(9px);
    max-width:calc(100% - 28px)}
  .vtodock.show{display:flex}
  .vtodock .seg{display:flex;gap:3px;background:rgba(255,255,255,.09);border-radius:999px;padding:3px}
  .vtodock .seg button{border:none;background:transparent;color:#d6e6f2;border-radius:999px;
    padding:6px 13px;font-size:.76rem;font-weight:700;cursor:pointer;letter-spacing:.01em;
    transition:background .18s ease,color .18s ease}
  .vtodock .seg button[aria-pressed=true]{background:#fff;color:#0d2436}
  .vtodock .sep{width:1px;align-self:stretch;background:rgba(255,255,255,.16)}
  .vtodock .act{border:1px solid rgba(255,255,255,.22);background:transparent;color:#d6e6f2;
    border-radius:11px;padding:6px 11px;font-size:.74rem;font-weight:600;cursor:pointer;white-space:nowrap}
  .vtodock .act[aria-pressed=true]{background:rgba(47,227,198,.24);border-color:transparent;color:#eafff8}
  .vtodock .act:active{background:rgba(255,255,255,.16)}
  .vtodock .wipewrap{display:none;align-items:center;gap:7px}
  .vtodock .wipewrap.show{display:flex}
  .vtodock input[type=range]{width:120px}
  .vtodock .hint{font-size:.68rem;color:#9fb8cb;white-space:nowrap}
  .wipeline{stroke:#2fe3c6;stroke-width:1.5;vector-effect:non-scaling-stroke;pointer-events:none}
  @media (pointer:coarse){ .vtodock .seg button,.vtodock .act{min-height:42px} }
  @media (max-width:640px){ .vtodock .hint{display:none} .vtodock input[type=range]{width:84px} }
</style>
<script>
/* ==========================================================================
   The Before / After switch already existed, but it lived inside the layer
   bar — a horizontally scrolling strip that clips its own contents, so on most
   screens it was half hidden behind the layer toggles. Comparing states is the
   whole point of a VTO, so it gets its own dock on the canvas, next to the
   thing it changes, and gains the two gestures that actually get used: hold to
   peek at the original, and a wipe divider.
   Everything drives the original setFilmState, so nothing forks.
   ========================================================================== */
document.addEventListener('DOMContentLoaded', function(){
  var wrap = document.querySelector('.viewer-wrap');
  var sw   = document.getElementById('stateSwitch');
  var svg  = document.getElementById('cephSvg');
  var vto  = document.getElementById('vtoLayer');
  var K = window.INKD;
  if(!wrap || !sw || !svg || !vto || !K || document.getElementById('vtoDock')) return;
  var setFilmState = K.setFilmState;

  var dock = document.createElement('div');
  dock.className = 'vtodock'; dock.id = 'vtoDock';
  dock.innerHTML =
    '<span class="sep" hidden></span>' +
    '<button class="act" id="vtoPeek" type="button" title="Hold to see the original (or hold the V key)">Hold to peek</button>' +
    '<button class="act" id="vtoWipeBtn" type="button" aria-pressed="false">Wipe</button>' +
    '<span class="wipewrap" id="vtoWipeWrap"><input type="range" id="vtoWipePos" min="0" max="100" value="50" aria-label="Wipe position"></span>' +
    '<span class="hint">B · O · A to switch, hold V to peek</span>';

  /* re-home the existing switch rather than building a second one */
  sw.classList.add('seg');
  dock.insertBefore(sw, dock.firstChild);
  wrap.appendChild(dock);

  /* ---- wipe: clip the VTO layer to one side of a moving divider ---------- */
  var NS = 'http://www.w3.org/2000/svg';
  var defs = svg.querySelector('defs') || svg.insertBefore(document.createElementNS(NS,'defs'), svg.firstChild);
  var cp = document.createElementNS(NS,'clipPath');
  cp.setAttribute('id','vtoWipeClip'); cp.setAttribute('clipPathUnits','userSpaceOnUse');
  var cpRect = document.createElementNS(NS,'rect');
  cp.appendChild(cpRect); defs.appendChild(cp);
  var line = document.createElementNS(NS,'line');
  line.setAttribute('class','wipeline'); line.style.display='none';
  svg.appendChild(line);

  var wiping = false;
  function vb(){ var b = svg.viewBox.baseVal; return (b && b.width) ? b : {x:0,y:0,width:800,height:600}; }
  function drawWipe(){
    if(!wiping) return;
    var b = vb(), pct = (+document.getElementById('vtoWipePos').value)/100;
    var x = b.x + b.width*pct;
    cpRect.setAttribute('x', x); cpRect.setAttribute('y', b.y);
    cpRect.setAttribute('width', Math.max(0, b.x + b.width - x));
    cpRect.setAttribute('height', b.height);
    line.setAttribute('x1',x); line.setAttribute('y1',b.y);
    line.setAttribute('x2',x); line.setAttribute('y2',b.y+b.height);
  }
  function setWipe(on){
    wiping = on;
    document.getElementById('vtoWipeBtn').setAttribute('aria-pressed', String(on));
    document.getElementById('vtoWipeWrap').classList.toggle('show', on);
    line.style.display = on ? '' : 'none';
    if(on){
      setFilmState('overlay');
      vto.setAttribute('clip-path','url(#vtoWipeClip)');
      drawWipe();
    } else {
      vto.removeAttribute('clip-path');
    }
  }
  document.getElementById('vtoWipeBtn').addEventListener('click', function(){ setWipe(!wiping); });
  document.getElementById('vtoWipePos').addEventListener('input', drawWipe);
  /* the viewBox moves with pan and zoom, so the divider has to follow it */
  new MutationObserver(drawWipe).observe(svg, {attributes:true, attributeFilter:['viewBox']});

  /* ---- hold to peek ------------------------------------------------------ */
  var peekPrev = null;
  function peekOn(){
    if(peekPrev !== null) return;
    peekPrev = K.filmState || 'overlay';
    if(wiping) setWipe(false);
    setFilmState('before');
    document.getElementById('vtoPeek').setAttribute('aria-pressed','true');
  }
  function peekOff(){
    if(peekPrev === null) return;
    setFilmState(peekPrev); peekPrev = null;
    document.getElementById('vtoPeek').setAttribute('aria-pressed','false');
  }
  var peekBtn = document.getElementById('vtoPeek');
  ['pointerdown'].forEach(function(e){ peekBtn.addEventListener(e, function(ev){ ev.preventDefault(); peekOn(); }); });
  ['pointerup','pointerleave','pointercancel'].forEach(function(e){ peekBtn.addEventListener(e, peekOff); });

  document.addEventListener('keydown', function(e){
    if(e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    var t = e.target, tag = t && t.tagName;
    if(tag==='INPUT' || tag==='TEXTAREA' || tag==='SELECT' || (t && t.isContentEditable)) return;
    if(!dock.classList.contains('show')) return;
    var k = e.key.toLowerCase();
    if(k==='v'){ e.preventDefault(); peekOn(); return; }
    if(k==='b'){ e.preventDefault(); if(wiping) setWipe(false); setFilmState('before'); }
    if(k==='o'){ e.preventDefault(); if(wiping) setWipe(false); setFilmState('overlay'); }
    if(k==='a'){ e.preventDefault(); if(wiping) setWipe(false); setFilmState('after'); }
  });
  document.addEventListener('keyup', function(e){ if(e.key.toLowerCase()==='v') peekOff(); });
  window.addEventListener('blur', peekOff);

  /* ---- the dock only exists once there is something to compare ----------- */
  function refresh(){
    var has = vto.childNodes.length > 0;
    dock.classList.toggle('show', has);
    if(!has && wiping) setWipe(false);
  }
  new MutationObserver(refresh).observe(vto, {childList:true});
  refresh();
});
</script>
</body>
</html>
