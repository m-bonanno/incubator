import {
  supposeRelease,
  type Facts,
  type FailureKind,
  type NotYet,
  type Offered,
  type Refused,
  type Release,
  type Unhandled,
  type Way,
  type WhyNot,
  type Workflow,
} from '@monster-oven/core';

type Words<T extends string> = Readonly<Record<T, string>>;

const WHY_NOT: Words<WhyNot> = {
  added: 'già aggiunto',
  archived: 'archiviato',
  'no issues': 'le issue sono spente',
  'no pull requests': 'le pull request sono spente',
  empty: 'vuoto',
  'cannot write': 'il tuo account non può scriverci',
};

export const lineOf = ({ name, whyNot }: Offered): string =>
  whyNot === undefined ? name : `${name} — ${WHY_NOT[whyNot]}`;

/** Why the engine gave no answer, or not the one that was asked for. */
export interface Problem {
  readonly kind: FailureKind | Refused | 'broken';
  readonly until?: number;
}

const PROBLEMS: Words<Exclude<Problem['kind'], 'limit'>> = {
  missing:
    'gh, il programma con cui Monster Oven legge GitHub, non si trova. Installalo da cli.github.com. Se poi «Riprova» non basta, chiudi e riapri Monster Oven.',
  'signed out':
    'gh non è collegato al tuo account GitHub. Esegui gh auth login in un terminale, poi riprova.',
  refused: "GitHub non accetta l'accesso di gh. Esegui gh auth login in un terminale, poi riprova.",
  'bad configuration':
    'gh non riesce a leggere la sua configurazione. Prova gh auth status in un terminale: ti dice quale file non va.',
  'no network': 'GitHub non si raggiunge. Controlla la connessione, poi riprova.',
  'no answer': 'GitHub non ha risposto in tempo. Controlla la connessione, poi riprova.',
  unexpected:
    'La lettura da GitHub non è riuscita, e Monster Oven non sa perché. Riprova tra poco.',
  'not found':
    'GitHub non trova più questo repository: può essere stato cancellato, o il tuo account non può più vederlo.',
  'not listed': "Questo repository non è più nell'elenco. Torna indietro e sceglilo di nuovo.",
  'look again': 'Ho riletto le regole da GitHub: controllale e conferma di nuovo.',
  unreadable:
    'I profili salvati non si possono leggere: finché è così non se ne può aggiungere, cambiare o togliere nessuno.',
  'not written':
    'I profili non si sono potuti scrivere sul disco, e niente è cambiato. Prova di nuovo.',
  broken: 'Il motore non ha risposto come doveva. Riprova.',
};

export function problem({ kind, until }: Problem): string {
  if (kind !== 'limit') return PROBLEMS[kind];
  const ended = 'Le letture che GitHub permette sono finite.';
  if (until === undefined) return `${ended} Riprova più tardi.`;
  const time = new Date(until).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  return `${ended} Si può riprovare dalle ${time}.`;
}

/** The last two are never held by the form, which offers only what is allowed. */
export const NOT_YET: Words<NotYet> = {
  'no base': 'Prima scegli un ramo che esiste',
  'cannot write': 'Il tuo account non può scrivere in questo repository',
  'no way left': 'GitHub non permette nessun modo di unire su questo ramo',
  'no way chosen': 'Prima scegli come si unisce',
  'no release': 'Prima scegli quando esce una versione',
  'no workflow': 'Prima scegli il workflow che rilascia',
  'way not allowed': 'Prima scegli come si unisce',
  'check not offered': 'Prima scegli di nuovo i controlli',
};

export const WAYS: Words<Way> = {
  squash: 'Un commit per PR',
  merge: 'Commit di unione',
  rebase: 'Tutti i commit, in fila',
};

export const RELEASES: Words<Release['how']> = {
  'by itself': "Da sola, dopo un'unione",
  'by hand': 'A mano',
  never: 'Mai',
};

export const ACCOUNTS: Words<Facts['account']> = {
  administrator: 'Amministratore',
  write: 'Scrivere',
  none: 'Non puoi scrivere',
};

export function protectionMissing(protection: Facts['protection']): string | undefined {
  return {
    some: undefined,
    none: 'Il ramo non ha protezioni.',
    'not offered':
      'GitHub non offre protezioni per questo repository: è privato, su un piano gratuito.',
    'partly hidden':
      'Il tuo account non può vedere tutte le protezioni: quello che manca qui sotto non si sa.',
    unknown:
      'GitHub ha dato una risposta che Monster Oven non conosce: le protezioni non si sanno tutte. Finché è così, nessuna PR sarà detta verde.',
  }[protection];
}

export const fileOf = ({ path }: Workflow): string => path.slice(path.lastIndexOf('/') + 1);

/** What the release was supposed from, in the order in which it is supposed. */
export function signsOf(facts: Facts): string {
  const { workflows, releaseFiles, tags, releases } = facts;
  if (!workflows.told) return 'Non si sa quali workflow ci sono.';
  const signs = workflows.value.filter(({ sign }) => sign);
  const on = signs.filter(({ off }) => !off);
  const supposed = supposeRelease(facts);
  const byItself = on.find(
    ({ path }) => supposed?.how === 'by itself' && supposed.workflow === path,
  );
  if (byItself) return `C'è un workflow di rilascio: ${fileOf(byItself)}.`;
  const [first] = on;
  if (first) return `C'è un workflow di rilascio che un'unione non avvia: ${fileOf(first)}.`;
  const [off] = signs;
  if (off) return `C'è un workflow di rilascio, ma è spento: ${fileOf(off)}.`;

  const none = workflows.value.length === 0 ? 'Nessun workflow su questo ramo. ' : '';
  const [file] = releaseFiles;
  if (file !== undefined) return `${none}C'è il file di uno strumento di rilascio: ${file}.`;
  if (tags + releases > 0) return `${none}Ci sono già dei tag o delle versioni.`;
  return `${none}Nessun segno di un rilascio.`;
}

const GITHUB_NAMES: Readonly<Partial<Record<string, string>>> = {
  branch_name_pattern: 'Nome dei rami',
  code_scanning: 'Analisi del codice',
  commit_author_email_pattern: "Email dell'autore dei commit",
  commit_message_pattern: 'Messaggio dei commit',
  committer_email_pattern: 'Email di chi fa i commit',
  copilot_code_review: 'Revisione di Copilot',
  creation: 'Creazione del ramo limitata',
  deletion: 'Cancellazione del ramo limitata',
  file_extension_restriction: 'Tipi di file vietati',
  file_path_restriction: 'Percorsi di file vietati',
  max_file_path_length: 'Lunghezza dei percorsi di file',
  max_file_size: 'Dimensione dei file',
  merge_queue: 'Coda di unione',
  non_fast_forward: 'Push forzati vietati',
  required_deployments: 'Pubblicazioni richieste',
  required_signatures: 'Commit firmati',
  update: 'Aggiornamenti del ramo limitati',
  workflows: 'Workflow richiesti',
  enforce_admins: 'Regole valide anche per gli amministratori',
  lock_branch: 'Ramo in sola lettura',
  required_conversation_resolution: 'Conversazioni da risolvere',
  restrictions: 'Persone che possono scrivere sul ramo',
  bypass_pull_request_allowances: 'Persone che possono saltare la PR',
  dismiss_stale_reviews: 'Approvazioni annullate da un nuovo push',
  dismiss_stale_reviews_on_push: 'Approvazioni annullate da un nuovo push',
  dismissal_restrictions: 'Persone che possono annullare le approvazioni',
  require_code_owner_review: 'Approvazione dei responsabili del codice',
  require_code_owner_reviews: 'Approvazione dei responsabili del codice',
  require_last_push_approval: "Approvazione dell'ultimo push",
  required_review_thread_resolution: 'Conversazioni da risolvere',
  required_reviewers: 'Revisori richiesti',
};

const NEVER_STOPS_A_MERGE = new Set([
  'creation',
  'deletion',
  'non_fast_forward',
  'copilot_code_review',
]);

/** One line for each rule or setting, and what follows from them. */
export function notHandled(list: readonly Unhandled[]): string[] {
  const lines = list.map(({ rule, setting }) => {
    const name = setting ?? rule;
    const what = setting === undefined ? 'la regola' : "l'impostazione";
    return `${GITHUB_NAMES[name] ?? name}: ${what} c'è, ma Monster Oven non la gestisce.`;
  });
  const stops = list.some(({ rule }) => !NEVER_STOPS_A_MERGE.has(rule));
  return [...new Set(lines), ...(stops ? ["GitHub potrebbe rifiutare l'unione."] : [])];
}
