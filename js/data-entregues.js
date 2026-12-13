/* Agència Digital — Calendari d'entregues de cada grup
   Cada data és el darrer dia per entregar (fins a les 23:59 d'aquell dia, hora del dispositiu).
   Les claus són els identificadors de les tasques: projectes (GD.projects) i webs del Taller («web-N»).
   Per canviar una data, edita-la aquí (format AAAA-MM-DD). Per afegir un grup, copia'n un i canvia el codi.
   Calendari intensiu: dues entregues per setmana (projecte i web del mateix client, o dues webs) i s'acaba a finals de gener.
   CM10-2B i CM10-2A van al mateix ritme (mateixes dates des del 27/11); CM20-2, els dijous.
   Can Jordi es lliura la setmana del 23/11 perquè l'alumnat avanci la campanya fins al capítol 2.2 (Bellmunt, 1/12).
   Bellmunt (capítol 2.2) s'entrega el dimecres 2/12 (CM20-2, el dijous 3/12) i la web 2 (restaurant amb reserves) el divendres 4/12, tots els grups.
   La web 3 s'entrega el diumenge 13/12 (tots els grups). Per buidar el RA2 s'han tret del calendari les webs 6, 7 i 8
   (es poden fer igualment al Taller, sense data ni penalització). Les tasques del RA1 es mantenen.
   CM10: la web 4 i els continguts de la Berta s'entreguen el diumenge 20/12.
   CM20-2 no juga fins a la setmana de l'11/1: les seves entregues pendents passen als dijous 14/1, 21/1, 28/1 i 4/2.
   S'han saltat les vacances de Nadal (21/12–7/1) i el festiu del 8/12. */
window.GD = window.GD || {};

GD.entregues = {
  'CM10-2B': {
    'pla-forn': '2026-11-17',
    'campanya-forn': '2026-11-17',
    'web-1': '2026-11-17',
    'local-jordi': '2026-11-27',
    'b2b-miquel': '2026-12-02',
    'web-2': '2026-12-04',
    'web-3': '2026-12-13',
    'web-4': '2026-12-20',
    'continguts-berta': '2026-12-20',
    'web-5': '2027-01-12',
    'franca-amelie': '2027-01-19'
  },
  'CM10-2A': {
    'pla-forn': '2026-11-24',
    'campanya-forn': '2026-11-24',
    'web-1': '2026-11-24',
    'local-jordi': '2026-11-27',
    'b2b-miquel': '2026-12-02',
    'web-2': '2026-12-04',
    'web-3': '2026-12-13',
    'web-4': '2026-12-20',
    'continguts-berta': '2026-12-20',
    'web-5': '2027-01-12',
    'franca-amelie': '2027-01-19'
  },
  'CM20-2': {
    'pla-forn': '2026-11-12',
    'campanya-forn': '2026-11-12',
    'web-1': '2026-11-19',
    'local-jordi': '2026-11-26',
    'b2b-miquel': '2026-12-03',
    'web-2': '2026-12-04',
    'web-3': '2027-01-14',
    'web-4': '2027-01-21',
    'continguts-berta': '2027-01-21',
    'web-5': '2027-01-28',
    'franca-amelie': '2027-02-04'
  }
};

/* Què passa si no s'entrega a temps (s'aplica un sol cop per tasca, quan passa la data):
   - el client reclama una indemnització: finePct % del pagament màxim de la tasca (com a mínim fineMin €);
   - la confiança del client baixa (trust) i també la reputació de l'agència (rep);
   - si s'entrega més tard, el client només paga latePayPct % del que tocaria segons la nota. */
GD.ENTREGA = { finePct: 20, fineMin: 100, trust: -2, rep: -2, latePayPct: 50 };

// Data límit (final del dia) d'una tasca per a un grup, o null si el grup no en té
GD.dueDate = (classe, task) => {
  const g = GD.entregues[classe], d = g && g[task];
  if (!d) return null;
  const [y, m, dd] = d.split("-").map(Number);
  return new Date(y, m - 1, dd, 23, 59, 59);
};
