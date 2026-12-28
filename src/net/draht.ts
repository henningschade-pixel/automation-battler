// Verpacken für die Leitung. Ohne PeerJS, damit testbar.
// PeerJS schickt mit BinaryPack, und das verfälscht zwei Dinge: aus undefined wird null (ein Befehl mit
// filter: undefined galt dann als ungültig, das Einfügen einer Kopie tat beim Gast nichts) und große negative Zahlen
// werden gerundet (dreistöckige Formen als Filterwert). Als JSON-Text kommt beides genau an.
export const einpacken = (d: unknown): string | undefined => JSON.stringify(d);

export function auspacken(d: unknown): unknown {
  if (typeof d !== 'string') return d; // von einer älteren Version: unverpackt, die Versionsprüfung meldet es
  try {
    return JSON.parse(d);
  } catch {
    return {};
  }
}
