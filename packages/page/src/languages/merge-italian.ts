import { formatsOf } from './formats.ts';
import type { MergeWords } from './merge-english.ts';

const { number, time, day, isToday } = formatsOf('it-IT', { day: '2-digit', month: '2-digit' });
const when = (at: number) => (isToday(at) ? `alle ${time(at)}` : `il ${day(at)} alle ${time(at)}`);
const checks = (many: number) =>
  many === 1 ? '1 controllo richiesto' : `${number(many)} controlli richiesti`;

export const mergeItalian: MergeWords = {
  yours: 'tua',
  seeGitHub: 'Apri su GitHub',

  card: {
    read: 'Leggi, poi unisci',
    withoutApproval: "Si unisce senza l'approvazione di un altro",
    noApproval: 'Approvazione mancante',
    thenMerge: 'Poi la unisci da qui',
    approve: 'Approvala su GitHub',
    rulesChanged: (repository) =>
      `Le regole di ${repository} sono cambiate su GitHub: riconfermale, poi la unisci`,
    seeRules: 'Rivedi le regole',
    merging: 'Si sta unendo',
    yesAt: (at) => `Hai detto sì ${when(at)}`,
    yes: 'Hai detto sì',
    notKnown: 'Unione: non si sa',
    askedAgain: 'Glielo richiedo ogni minuto. Intanto non riprovo, così non si unisce due volte.',
    merged: 'Unita',
    notMerged: (why) => `Non l'ho unita. ${why}`,
  },

  before: {
    reading: 'La sto leggendo da GitHub…',
    contains: 'Che cosa contiene',
    hadRead: 'Quello che avevi letto',
    closes: (issue, title) => `Chiude l'issue #${String(issue)} «${title}»`,
    closesNone: 'Non chiude nessuna issue',
    files: (many) => `${number(many)} file ${many === 1 ? 'cambiato' : 'cambiati'}`,
    lastChange: (at) =>
      isToday(at) ? `Ultima modifica oggi alle ${time(at)}` : `Ultima modifica ${when(at)}`,
    git: (commit, branch, way) =>
      `Per chi usa git: commit ${commit}, nel ramo «${branch}»${way === undefined ? '' : `, con «${way}»`}`,
    updated: "Aggiornata dopo che l'hai aperta",
    updatedText: (at, branch) =>
      `L'ho rimessa su «${branch}» ${when(at)}, perché era in conflitto. Quindi può avere righe diverse da quelle che avevi letto.`,
    noneSolved:
      "Alla fine le due modifiche andavano insieme senza cambiarne nessuna, e Claude non l'ha toccata. I controlli sono passati di nuovo.",
    left: "Che cosa ha lasciato com'è la seconda lettura",
    text: 'Il testo di chi ha scritto la modifica',
    noText: 'Chi ha scritto la modifica non ha lasciato un testo.',
    seeChanges: 'Vedi che cosa cambia, su GitHub',
    checks: 'Controlli',
    allPassed: (many) => `${checks(many)}, ${many === 1 ? 'passato' : 'tutti passati'}`,
    somePassed: (many, skipped) =>
      `${checks(many)}: ${number(many - skipped)} ${many - skipped === 1 ? 'passato' : 'passati'}, ${number(skipped)} ${skipped === 1 ? 'saltato' : 'saltati'}`,
    required: (many) => checks(many),
    someFailed: (many, names) => `${checks(many)}. Non passati: ${names}`,
    noCheck: 'Questo repository non ne richiede: nessuno ha provato questa modifica.',
    seeChecks: (many) => (many === 1 ? 'Vedi il controllo' : `Vedi i ${number(many)} controlli`),
    passed: 'Passato',
    skipped: 'Saltato',
    notPassed: 'Non passato',
    notTried: 'Che cosa non è stato provato',
    wereSkipped: (many, names) =>
      many === 1
        ? `Saltato: ${names}. Non è stato provato, ma GitHub lo conta come passato.`
        : `Saltati: ${names}. Non sono stati provati, ma GitHub li conta come passati.`,
    toKnow: 'Da sapere',
    onlyChecks:
      'I controlli guardano solo quello per cui sono fatti. Se qualcuno ha provato la modifica a mano, GitHub non lo dice: può averlo scritto nel suo testo.',
  },

  out: {
    beta: 'Se la unisci, di solito esce una beta',
    betaFor: (all) => {
      if (all === 'not known') {
        return 'Una beta è per chi vuole provarla. Per darla a tutti serve un altro tuo sì, dopo.';
      }
      return all === undefined
        ? 'Una beta è per chi vuole provarla. Una versione per tutti non è ancora uscita: per farla serve un altro tuo sì, dopo.'
        : `Una beta è per chi vuole provarla. Tutti gli altri restano sulla ${all}. Per darla a tutti serve un altro tuo sì, dopo.`;
    },
    byGitHub: (last) =>
      `La fa GitHub, da sola. Il numero si sa quando esce${last === undefined ? '.' : `: l'ultima è la ${last}.`}`,
    usually: (repository) => `«Di solito», perché ${repository} può avere regole sue.`,
    version: 'Se la unisci, di solito esce una versione per tutti',
    versionFor: (repository, all) =>
      `In ${repository} da questo ramo non escono beta per provarla prima. Se il rilascio riesce arriva a tutti${all === undefined ? '.' : `, al posto della ${all}.`}`,
    nothing: 'Se la unisci, di solito non esce niente',
    nothingFor: (last) =>
      `Dal titolo che avrà, è un tipo di modifica che di solito non fa uscire versioni.${last === undefined ? '' : ` L'ultima resta la ${last}.`}`,
    notKnown: 'Se la unisci può uscire una versione',
    notKnownFor: (repository, file) =>
      `Parte il rilascio di ${repository} (${file}), ma che cosa farà uscire non si sa prima.`,
    byHand: 'Se la unisci non esce ancora niente',
    byHandFor: (repository) =>
      `In ${repository} la versione la fai uscire tu, quando vuoi. Questa modifica aspetta la prossima.`,
    never: 'Se la unisci non esce niente',
    neverFor: (repository) => `In ${repository} non escono versioni.`,
    lastFailed: (repository, pull) =>
      `L'ultimo rilascio di ${repository} è fallito, e la PR ${String(pull)} non è ancora in nessuna versione. Se questo riesce, porta anche quella. Se il guasto c'è ancora, può fallire anche questo.`,
    lastHalf: (repository) =>
      `L'ultimo rilascio di ${repository} è fallito a metà. Se il guasto c'è ancora, può fallire anche questo.`,
    seeFailed: 'Vedi il rilascio fallito',
    yourYes: 'Basta il tuo sì',
    yourYesText:
      "GitHub vorrebbe l'approvazione di un'altra persona. La PR è tua, e il tuo account può passare oltre quella regola: succede quando premi. I controlli restano obbligatori.",
    missing: "Manca l'approvazione di un'altra persona",
    missingText: (repository) =>
      `La chiede una regola di ${repository} su GitHub. Se lavori da solo è normale che manchi: il tuo account può passarci oltre, e succede se premi. GitHub può ancora dire di no, e allora non si unisce niente.`,
    noUndo: 'Una volta unita, da qui non si annulla.',
    merge: 'Unisci',
    mergeWithout: 'Unisci senza approvazione',
    mergeForAll: 'Unisci e rilascia a tutti',
    by: (account) => `La unisce l'account di GitHub «${account}».`,
    onlyThis:
      'Il tuo sì vale solo per quello che vedi qui. Se intanto cambia qualcosa, mi fermo e te lo dico.',
  },

  stop: {
    nothing: 'Non ho unito niente.',
    readAgain: 'Rileggila qui',
    checksAgain: 'Rileggi i controlli',
    again: 'Riprova',
    changed: "È cambiata dopo che l'hai letta",
    changedText:
      'È stata aggiunta una modifica. Il tuo sì era per quella di prima: leggila di nuovo, poi decidi.',
    account: "L'account di GitHub non è più quello",
    accountText:
      "Adesso gh è collegato con un altro account di GitHub, e non con quello che avevi letto qui. L'avrebbe unita lui. Rileggila: trovi il nome di chi la unisce. Se vuoi quello di prima, cambia account con gh auth switch.",
    seeDifferences: 'Vedi le modifiche su GitHub',
    red: 'Un controllo non è più verde',
    redText: (names) =>
      `Non passati: ${names}. Finché non torna verde non si può unire: la trovi in «Controlli».`,
    repair:
      'Su GitHub vedi cosa ha stampato il controllo, e puoi farlo ripartire. Per ora da qui non posso farlo riparare a Claude.',
    seeWhy: 'Vedi perché su GitHub',
    waiting: 'I controlli non sono finiti',
    waitingText: (why) => `${why}. Quando sono verdi torna in «Il tuo OK».`,
    notKnown: 'I controlli non si sanno',
    notKnownText: (why) => `${why}. Senza saperlo non la unisco.`,
    otherState: 'Non era più pronta',
    otherStateText: 'I suoi controlli non sono più verdi, o così non si può unire.',
    conflict: "È in conflitto con un'altra modifica",
    conflictText: (branch) =>
      `Toccano le stesse parti. L'altra è già in «${branch}», e GitHub non sa quale tenere. Finché non è risolto, lì non parte nessun controllo.`,
    update: 'Prima va aggiornata',
    updateText: (branch) =>
      `Intanto in ${branch} è entrata un'altra modifica, e GitHub vuole che siano provate insieme. Apri la PR e premi «Update branch»: i controlli ripartono, poi torna qui per il tuo OK.`,
    doUpdate: 'Aggiornala su GitHub',
    oneAtATime: 'Ne unisco una alla volta',
    oneText: (pull) =>
      `Adesso sto unendo la ${pull}. Quando ha finito ricontrollo questa, e il pulsante torna.`,
    closed: 'È stata chiusa',
    closedText: "Qualcuno l'ha chiusa su GitHub, senza unirla. Se la vuoi ancora, riaprila lì.",
    mergedAlready: 'È già unita',
    mergedText:
      "Qualcuno l'ha unita su GitHub. Se ne è partito un rilascio, lo trovi in «Unite e rilasciate».",
    rules: 'Prima riconferma le regole',
    rulesText: (repository) =>
      `Le regole di ${repository} sono cambiate su GitHub: riconfermale, poi la unisci.`,
    notTold: "Manca un'approvazione, e non te l'avevo detto",
    notToldText: (repository) =>
      `La regola di ${repository} vale da adesso, o prima non la conoscevo. Puoi passare oltre, ma decidi sapendolo.`,
    draft: 'È una bozza',
    draftText:
      "Chi la scrive non l'ha ancora finita: si unisce quando su GitHub la segna come pronta.",
    change: 'Qualcuno ha chiesto una modifica',
    changeText: "L'ha chiesta su GitHub. Si unisce quando lì è risolta.",
    yourApproval: 'Manca la tua approvazione',
    yourApprovalText: 'GitHub la chiede, e puoi darla tu. Poi torna qui e uniscila.',
    otherApproval: "Serve l'approvazione di un altro",
    otherApprovalText: (repository) =>
      `Una regola di ${repository} la chiede, e tu non puoi passarci oltre. Quando c'è, la PR torna in «Il tuo OK».`,
    otherRules: 'Questa si unisce su GitHub',
    otherRulesText: (repository) =>
      `Manca l'approvazione di un'altra persona, e ${repository} ha altre regole che Monster Oven non sa controllare. Passando oltre l'approvazione salterei anche quelle, quindi da qui non la unisco.`,
    blocked: 'GitHub per ora non la lascia unire',
    blockedText:
      'Non dice perché. Aprila su GitHub: che cosa manca è scritto in fondo alla sua pagina.',
    noAnswer: 'GitHub non dice ancora se si può unire',
    noAnswerText: 'Lo sta controllando. Di solito bastano pochi secondi.',
    cannotWrite: 'Il tuo account non può unirla',
    cannotWriteText: (repository) => `Aspetta qualcuno che può scrivere in ${repository}.`,
    refused: "GitHub non l'ha unita",
    refusedSaid: (said) => `GitHub risponde, in inglese: «${said}».`,
    refusedThen: 'Aprila su GitHub: se lì si può unire, il pulsante è in fondo alla pagina.',
    unreachable: 'GitHub non si raggiunge',
    unreachableText:
      'Non ho potuto ricontrollare la PR prima di unirla. Controlla la connessione, poi riprova.',
    github: 'Non ho potuto chiedere a GitHub',
    cut: 'Mi sono fermato a metà',
    cutText:
      'Dopo il tuo sì Monster Oven si è chiuso, o GitHub non ha risposto. Ho ricontrollato su GitHub: non è unita. Se la vuoi ancora, rileggila e premi di nuovo.',
    unexpected: 'Qualcosa non è andato',
    unexpectedText: 'Monster Oven non sa perché. Riprova.',
  },

  merged: {
    title: 'PR unite',
    none: 'Nessuna PR unita',
    waiting: 'Rilascio in attesa',
    waitingText: (at) => `Unita ${when(at)}. Il rilascio non è ancora partito`,
    late: 'Rilascio non partito',
    lateText: (at) => `Unita ${when(at)}, ma GitHub non mostra nessun rilascio partito da lei`,
    atWork: 'Rilascio in corso',
    startedAt: (at) => `Partito ${when(at)}`,
    comesOut: {
      beta: 'Di solito ne esce una beta',
      version: 'Di solito ne esce una versione',
      nothing: 'Di solito da questo tipo di modifica non esce niente',
      'not known': 'Che cosa ne esce si sa alla fine',
    },
    seeAtWork: 'A che punto è',
    replaced: 'Rilascio sostituito',
    replacedText: (pull) =>
      `Ne è partito uno più nuovo, quello della PR ${String(pull)}: se riesce porta anche questa`,
    replacedFailed: (pull) => `Era nel rilascio della PR ${String(pull)}, che è fallito`,
    cancelled: 'Rilascio annullato',
    cancelledText: 'È stato annullato su GitHub: il prossimo che riesce porta anche questa',
    beta: 'Beta uscita',
    version: 'Versione uscita',
    isIn: (version, at) => `È nella ${version}${at === undefined ? '' : `, uscita ${when(at)}`}`,
    hadFailed: 'Il suo rilascio era fallito',
    merged: 'Unita',
    nothing: 'Finita: non ne è uscita nessuna versione',
    never: 'Finita: qui non escono versioni',
    betaFailed: 'Beta non uscita',
    versionFailed: 'Versione non uscita',
    half: 'Rilascio fallito a metà',
    failedText: (at) => `È unita, ma il rilascio è fallito ${when(at)}`,
    seeFailed: 'Vedi che cosa fare',
    toRelease: 'Da rilasciare',
    toReleaseText: 'È unita, ma non è in nessuna versione: la fai uscire tu, su GitHub',
    releases: 'Apri i rilasci su GitHub',
    notKnown: 'Rilascio: non si sa',
    notKnownText:
      'GitHub non ha detto tutto quello che serve per saperlo. Glielo richiedo ogni minuto',
  },

  release: {
    merging: 'Si sta unendo',
    freeIt: (repository) =>
      `Finché non si sa, in ${repository} non si uniscono altre PR da qui. Negli altri repository sì. Se resta così, per esempio perché ${repository} non c'è più o il tuo account non ci entra più, togli ${repository} da Monster Oven: su GitHub non cambia niente.`,
    steps: 'I passi',
    merged: 'Unita',
    into: (branch) => `In «${branch}»`,
    release: 'Rilascio',
    releaseOf: (pull) => `Rilascio della PR ${String(pull)}`,
    beta: 'Beta fuori',
    version: 'Versione fuori',
    done: 'Fatto',
    atWork: 'In corso',
    notYet: 'Non ancora',
    failed: 'Fallito',
    replaced: 'Sostituito',
    cancelled: 'Annullato',
    notOut: 'Non uscita',
    isHalf: 'A metà',
    notStarted: 'Non partito',
    notKnown: 'Non si sa',
    at: when,
    since: (at) => (isToday(at) ? `dalle ${time(at)}` : `dal ${day(at)} alle ${time(at)}`),
    isAtWork: 'Il rilascio è in corso',
    untilOut: 'Finché non è fuori, non si sa.',
    isWaiting: 'Il rilascio non è ancora partito',
    waitingText: 'Lo fa partire GitHub da solo, spesso dopo aver riprovato la modifica unita.',
    isLate: 'Il rilascio non è partito',
    lateText:
      'La modifica è unita, ma dopo un’ora GitHub non mostra nessun rilascio partito da lei. Il motivo può essere un controllo fallito dopo l’unione: su GitHub lo vedi.',
    isReplaced: 'Un rilascio più nuovo ha preso il suo posto',
    replacedText: (pull) =>
      `È partito quello della PR ${String(pull)}, e GitHub ha annullato questo. È normale. Se quello riesce, porta anche questa modifica.`,
    isCancelled: 'Il suo rilascio è stato annullato',
    cancelledText: 'La modifica è unita e non si perde: la porta il prossimo rilascio che riesce.',
    betaIsOut: 'La beta è fuori',
    versionIsOut: 'La versione è fuori',
    betaText: (version, all) =>
      `È la ${version}, per chi vuole provarla. ${all === 'not known' ? '' : all === undefined ? 'Una versione per tutti non è ancora uscita. ' : `Tutti gli altri restano sulla ${all}. `}Per darla a tutti serve un altro tuo sì, dopo.`,
    versionText: (version) => `È la ${version}, ed è per tutti.`,
    hadFailed: (version) =>
      `Il suo rilascio era fallito, ma la modifica è uscita con uno dopo: è nella ${version}. Non c'è altro da fare.`,
    betaNotOut: 'La beta non è uscita',
    versionNotOut: 'La versione non è uscita',
    stays: (all, beta) => {
      if (all === undefined) return beta === undefined ? '' : `In prova resta la ${beta}.`;
      return `Per tutti resta la ${all}${beta === undefined ? '.' : `, in prova resta la ${beta}.`}`;
    },
    half: 'Il suo rilascio è fallito a metà',
    halfText: (version) =>
      `La ${version} è già su GitHub, ma può mancare qualcosa, come i file da scaricare.`,
    notLost: 'La modifica è unita e non si perde: puoi occupartene con calma.',
    over: "È unita, e non c'è altro da aspettare",
    nothingText: 'Il rilascio è finito, e da questa modifica non è uscita nessuna versione.',
    neverText: 'In questo repository non escono versioni.',
    toRelease: 'È unita, e la fai uscire tu',
    toReleaseText:
      'Non è ancora in nessuna versione: il rilascio lo fai tu su GitHub, quando vuoi.',
    isNotKnown: 'Del suo rilascio non si sa',
    noNeed: 'Non serve aspettare qui',
    noNeedText:
      'Il rilascio lo fa GitHub, non questo computer: va avanti anche se chiudi Monster Oven. Quando è uscita, o se va male, lo leggi in cima alla prima pagina.',
    lastTook: (minutes) =>
      `L'ultima volta ci ha messo ${minutes === 0 ? 'meno di un minuto' : minutes === 1 ? 'circa un minuto' : `circa ${number(minutes)} minuti`}.`,
    updates: 'Questa pagina si aggiorna da sola.',
    youCan: 'Che cosa puoi fare',
    runAgain:
      'Prova prima a rifarlo partire, una volta. Si fa su GitHub: «Re-run jobs», poi «Re-run failed jobs».',
    openRun: 'Apri il rilascio su GitHub',
    thenIdea:
      'Se fallisce di nuovo serve una correzione. «Nuova idea» si apre con il collegamento al rilascio fallito: diventa una issue per Claude.',
    afterHalf:
      'Guarda su GitHub che cosa è mancato. Rifarlo partire può non bastare, perché la versione c’è già. «Nuova idea» si apre con il collegamento al rilascio fallito: diventa una issue per Claude.',
    idea: 'Nuova idea',
    ideaText: (pull, url) => `Il rilascio della PR ${String(pull)} è fallito: ${url}`,
    whatIsOut: 'Che cosa è uscito',
    onGitHub: (repository) =>
      `Su GitHub trovi che cosa contiene, e i file da scaricare se ${repository} ne ha.`,
    openBeta: 'Apri la beta su GitHub',
    openVersion: 'Apri la versione su GitHub',
  },

  news: {
    yourOk: (many) => `${number(many)} PR ${many === 1 ? 'aspetta' : 'aspettano'} il tuo OK`,
    atWork: (repository) => `Il rilascio di ${repository} è in corso`,
    brings: (pull, title) => `Porta la PR ${String(pull)}, «${title}»`,
    betaOut: (version, repository) => `È uscita la beta ${version} di ${repository}`,
    versionOut: (version, repository) => `È uscita la versione ${version} di ${repository}`,
    toTry: (pull, title) => `È da provare, e porta la PR ${String(pull)}, «${title}».`,
    forAll: (pull, title) => `È per tutti, e porta la PR ${String(pull)}, «${title}».`,
    stays: (all) => `Per tutti resta la ${all}.`,
    seeOut: 'Vedi che cosa è uscito',
    betaNotOut: (repository) => `La beta di ${repository} non è uscita`,
    versionNotOut: (repository) => `La versione di ${repository} non è uscita`,
    half: (repository) => `Il rilascio di ${repository} è fallito a metà`,
    isInHalf: (pull, title, version) =>
      `La PR ${String(pull)}, «${title}», è nella ${version}, ma può mancare qualcosa.`,
    notIn: (pull, title) =>
      `La PR ${String(pull)}, «${title}», è unita ma non è ancora in nessuna versione.`,
  },
};
