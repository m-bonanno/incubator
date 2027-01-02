# Decisions of the owner

Settled in an interview on 30 December 2026, one question at a time; what came later has its date. The owner's words are quoted as they gave them, in Italian: where they chose an option, the quote is that option's name.

## The goal

- "Io vorrei esattamente questo, non so dove lui fa questo, ma io vorrei lavorare con te esattamente così."
- "io vorrei veramente una pagina dove in quella maniera, con quella grafica animata, io vedo quello che tu stai facendo su GitHub e tu stesso, capisci?"
- "questo è un progetto incubatore di repository di Claude. [...] Io posso metterci dentro qualsiasi altra repository tipo Jobradar, Scia e segue il flusso."
- "Non devo più dover toccare Claude, GitHub, creiamo noi i comandi, creiamo noi i bottoni, creiamo noi le action che ci permettono di fare il lavoro che facciamo adesso, ma su un'unica pagina."

## The page

1. **Computer and phone.** "Computer e telefono". Live on the computer, a small delay on the phone. With the computer off, the last state and its time.
2. **Only the owner sees it.** "Solo io".
3. **Two views**: the whole factory with its lessons, and one session up close. "Fabbrica + sessione".
4. **The bar shows only what can be counted**: steps, then checks. "Passi e controlli". It never stands for time.
5. **ViraUI, as it proposes.** "Vale anche qui", then "Sì, fabbrica in ViraUI": the positions and movements of the picture, with ViraUI's look.
6. **What waits for the owner comes first.** No new notifications: "Nessun avviso nuovo".

## The commands

7. **Everything can be led from the page.** "Comando tutto da lì": approve, start, answer.
8. **Answers go from the page; a link to the session is the way out when that fails.** "Anche le risposte", with the chat as the fallback.
9. **Every change waits for the owner's approval, and several can be approved at once.** "Tutte, anche a gruppi". Later: "Noi dobbiamo poter dare dei comandi anche, tipo accetta tutto dall'interfaccia."

## The flow

10. **The queue moves on by itself, only with the issues the owner marked.** "Solo quelle che segno".
11. **A lesson after each piece of work.** "Una dopo ogni lavoro". One line in its pull request; only one that saves a later mistake is also written where every session reads it.
12. **A failure after a merge becomes an issue by itself, to be triaged.** "Sì, da valutare". One issue for one failure, however often it repeats.
13. **Several repositories, one flow.** "posso anche lavorare a 3 repo insieme, separate, e in pratica uso l'agent toolkit, Vira, UI, le stesse cose, le stesse indicazioni, gli stessi MD per tutte queste 3 repo e gestisco tutto quanto da là."

## The project

14. **A public repository of its own**, with nothing personal in it. "facciamola pubblica così ci gira la CI gratuitamente di GitHub, dove ovviamente se non ci sono dati sensibili miei".
15. **Free and open source.** "Ovviamente tutto free deve essere e open source."
16. **For others too, with donations.** "questa cosa deve essere open source e possiamo anche pubblicizzarla per essere usata da altri e ottenere donations." Each person runs it on their own computer, with their own Claude Code and GitHub. Nothing of it is paid for.
17. **A program on the computer.** "Se è più facile possiamo fare anche il locale sul computer con Tauri, ad esempio, così creiamo proprio un eseguibile [...] la cosa più solida scegli." The choice is [ADR 0001](../adr/0001-a-program-on-the-computer.md).
18. **Sign in, then work.** "appena apri questo incubator, tu fai l'accesso con Claude, fai l'accesso con GitHub e fai l'accesso con quello che serve e cominci a lavorare."
19. **One delivery with everything in it.** "Tutto insieme". A trial of what is uncertain comes before it. Decision 114 narrows it: the cards are dragged later.
20. **The standards of the other projects.** "semantic release, analisi statica, tutto quanto, tutti gli standard possibili che ti vengono in mente anche sulla CI/CD e sul workflow".
21. **Its name is Monster Oven, and it is a game of making monsters.** "trova un modo per disegnare un logo e dare un nome al nostro progetto, che faccia capire che in qualche modo sia proprio questo il gioco, creare dei mostri." In English: "vorrei comunque sponsorizzare in tutto il mondo". "quando hai scelto il nome che me l'hai proposto, fai tutti i cambiamenti."
22. **The logo is approved by designers.** "fanne ovviamente più versioni e falle rivedere da dei designer che l'approvano o no." Five versions, two rounds, three reviewers with the role of designer: [`logo.svg`](https://github.com/m-bonanno/monster-oven/blob/8a125e7ea07b7fbba19cf442be899eeddc1032d8/docs/brand/logo.svg) was the one all three approved, with [`logo-small.svg`](https://github.com/m-bonanno/monster-oven/blob/8a125e7ea07b7fbba19cf442be899eeddc1032d8/docs/brand/logo-small.svg) at 32 pixels and below. That logo is replaced: the one of decision 46 holds now, and it is not final until the search among the registered trademarks ([issue 26](https://github.com/m-bonanno/monster-oven/issues/26)).
23. **The [flow](./flow.md) is approved, and the tasks of an approved plan follow one another by themselves.** Asked "Approvi il flusso, con i compiti che vanno avanti da soli dopo il tuo sì al piano?", the owner answered "Si". The merge still waits for their approval.

## The flow, changed on 31 December 2026

The owner compared the flow with a way of working they already use, and six changes were proposed. Asked "Preparo l'aggiornamento del flusso con questi sei punti?", they answered: "Si tutte e 6 e poi vorrei anche che monster oven facesse un grill me quindi una specie di qualcosa dove tu scrivi un idea lui ti lancia il grill me, rispondi alle domande direttamente da monstr over e ti crea una o piu issue, un punto di ingresso".

24. **A model for each step**: Haiku to fetch, Opus for requirements and plan, Sonnet for the code. The person's Claude plan lasts longer.
25. **A plan that fits in one PR is executed directly**, without splitting it.
26. **The review before a PR is `self-review`, three rounds at most.** Then `handover` writes the PR's text.
27. **When a page or the engine changes, it is tried for real before the review**, so that what the trial makes change is reviewed too.
28. **An issue that changes once the work has begun**: a detail is checked at the end; a change of behaviour stops the work, and the plan is seen again. The owner reads the new text first, and says which of the two it is.
29. **What the owner writes when sending a PR back becomes requirements**, and goes through plan and work again. Since decision 112 a small correction can skip the plan.
30. **An idea can come before an issue.** The owner writes it in Monster Oven, is interviewed with `grill-me`, answers from there, and one or more issues come out.

The same day the owner answered the four points that these changes had left open.

31. **The issues that come out of an idea are created at once.** Asked "Dopo il grill, vuoi leggere le bozze delle issue prima che vadano su GitHub?", they answered "No, creale subito". They wait in "to triage", and none starts by itself. The search for private data still comes before. That answer is replaced: decision 113 holds now.
32. **The model of the other steps**: Sonnet to try the change and to write the PR's text; Opus for the interview, the hardening, the split into tasks and the review. Asked "Uso Sonnet per prova dal vivo e testo della PR, e Opus per gli altri passi?", they answered "Sì, così".
33. **`self-review` fixes what it finds by itself**, and asks the owner only before a fix that would reshape the change. Asked "Lascio che self-review corregga da sola, e ti chieda solo per i cambi grossi?", they answered "Sì, da sola".
34. **A PR cannot be merged while its issue has a text the owner has not read**, in "accept all" either. Asked "Blocco l'unione di una PR finché non hai letto il testo nuovo della sua issue?", they answered "No, avvisami solo", then at once "scusa blocca". The last answer holds.

What does not change: the tasks of an approved plan follow one another by themselves (decision 23), and both requirements and plan are hardened.

## Where a session runs, 31 December 2026

35. **A session runs in a `wslc` container, not a WSL2 distribution.** Shown the trial of [issue 10](https://github.com/m-bonanno/monster-oven/issues/10) — a distribution reaches the computer's files even locked down, a container reaches nothing of Windows and costs nothing — and asked on which to run the sessions, the owner chose "Il contenitore wslc". The choice and what it means: [ADR 0002](../adr/0002-a-closed-environment-on-windows.md).

## The app that opens, 31 December 2026

Asked while [issue 11](https://github.com/m-bonanno/monster-oven/issues/11) was prepared, each with a recommended answer. How it is made: [ADR 0003](../adr/0003-the-engine-the-page-and-the-window.md).

36. **The first page already has the six stations, empty.** "Subito le stazioni", over a page with only the logo and a sentence.
37. **A second start brings the open window to the front, and a wrong request reads nothing either.** "Sì, tieni entrambe".
38. **The engine's first command is to stop, and the state can be read.** "Arresto e stato", over a command made for the tests.
39. **The window stops the engine with that same request.** "Con la stessa richiesta", over a message between processes.
40. **The page's sandbox is never off.** "Sempre accesa". Where Ubuntu refuses it, the remedy is for this app alone: "Solo per questa app".
41. **A button starts the engine again, and it never starts again by itself. The page is light or dark as the computer is set.** "Confermo entrambe".
42. **With the keyboard, an empty page is scrolled.** "Scorrimento", over a Tab stop on each station.
43. **What closing the window does once sessions run is settled with issue 14.** "Issue 14".
44. **The tests of the real app are in the gates, on the owner's computer too.** "Sì, anche sul mio PC", over GitHub only.
45. **On Linux the engine keeps the one variable that Chromium adds by itself.** "Keep it, write it down", over deleting it. This question was asked in English.

## The logo and the page, 31 December 2026

Chosen on drawings, with made-up data.

46. **The logo is a monster that comes out of the oven.** "A, esce dal forno", among three directions. Three reviewers with the role of designer preferred it to the one of decision 22; the last retouches they asked for were not seen by them again. The files, and how to use them: [the logo](../brand/README.md). The trademarks have not been searched ([issue 26](https://github.com/m-bonanno/monster-oven/issues/26)), so it is not final.
47. **The page is "Il giro".** "Scelgo Il giro per la pagina", over "La scrivania" and "I binari". It is built with [issue 20](https://github.com/m-bonanno/monster-oven/issues/20).
48. **"Il tuo account" has a switch that stops the queue, the numbers of the activity, and three more settings.** Asked "Confermi l'interruttore che ferma la coda e i numeri dell'attività?", they answered "Sì, tienili". Asked "Tieni anche le altre tre impostazioni: misura proposta, apertura, avvio col computer?", they answered "Sì, tutte e tre". It is an issue of its own, [issue 44](https://github.com/m-bonanno/monster-oven/issues/44): asked "Scrivo questi testi su GitHub, con la issue nuova per l'account?", they answered "Sì, scrivili". The switch is also in [issue 14](https://github.com/m-bonanno/monster-oven/issues/14), and starting with the computer is in [issue 25](https://github.com/m-bonanno/monster-oven/issues/25).

## What the drawings of the page left to choose, 31 December 2026

Asked while the states that were missing were drawn.

49. **A pause frees the place at work.** Asked "Quando metti in pausa un lavoro, il suo posto si libera per un altro?", they answered "Sì, si libera". So another piece of work can take it, and one that is resumed goes on as soon as there is a place. For issues [14](https://github.com/m-bonanno/monster-oven/issues/14) and [21](https://github.com/m-bonanno/monster-oven/issues/21).
50. **The issue of a piece of work that is stopped goes back to "to triage".** Asked "Se fermi del tutto un lavoro, dove torna la sua issue?", they answered "In «Da valutare»", over "In «Prossime»", where it would start again by itself. The work done stays on the computer. For issues [14](https://github.com/m-bonanno/monster-oven/issues/14) and [21](https://github.com/m-bonanno/monster-oven/issues/21).
51. **While the base is red, only the PR that repairs it can be merged, still with the owner's yes.** Asked "Con le unioni ferme, la PR che ripara il ramo rosso può unirsi, sempre con il tuo sì?", they answered "Sì, solo quella", over merging it by hand on GitHub. For issues [18](https://github.com/m-bonanno/monster-oven/issues/18) and [19](https://github.com/m-bonanno/monster-oven/issues/19).
52. **The owner may say that what was found in an idea's issues is not private, and go on.** Asked "Se il programma segnala per errore un dato privato, puoi dirgli «Non è privato» e andare avanti?", they answered "Sì, decido io", over having it always taken out. The search is still made every time, and nothing is created before the answer. It was asked for an idea only ([issue 32](https://github.com/m-bonanno/monster-oven/issues/32)): what a session at work finds before it publishes is still [open](./roadmap.md#open-for-the-owner).
53. **On the page, "repository" is masculine.** Asked "Nella pagina scriviamo sempre «un repository»?", they answered "Sì, «un repository»", over "Una repository".

## Reading GitHub, 31 December 2026

54. **When an organisation's single sign-on hides some repositories, the list shows the others, and says that it is not whole and why.** Asked "What should the list do when an organisation's single sign-on hides some repositories?", they answered "Show part, say so", over "Keep failing". This question was asked in English. The engine tells it since [issue 49](https://github.com/m-bonanno/monster-oven/issues/49), and the page will say it with [issue 50](https://github.com/m-bonanno/monster-oven/issues/50).

## The journal, 31 December 2026

Asked while [issue 13](https://github.com/m-bonanno/monster-oven/issues/13) was prepared, each with a recommended answer. How it is made: [ADR 0005](../adr/0005-the-journal.md). The answers in English were given to questions asked in English.

55. **The journal knows that a question is open, and never its text or the answer.** "No, solo che c'è", over "Sì, salva i testi". If the computer stops before the answer arrives, it may have to be given again.
56. **With a damaged journal the program stops and asks.** "Si ferma e chiede", over "Riparte da solo". A button sets the damaged file aside without deleting it, and the yeses have to be given again.
57. **A last entry that is whole but damaged, or followed by bytes with no meaning, is a damaged journal too.** "Sì, si ferma", over "Va avanti da solo".
58. **The bytes of an entry cut half way are taken away before the next one is written.** "Sì, toglila", over "Lasciala, con una nota".
59. **An entry whose writing failed never counts, not even after a new start.** "Sì, aggiungi", over "No, lascia così".
60. **The journal is made now, proven with made-up acts.** "Sì, diario adesso", over "Aperta fino alla fine" and "Insieme alla 14". The real proofs go to the issues that add the acts.
61. **It is made in two PRs**, the journal and its rules, then the app. "Sì, due PR", over "Una PR, dopo la 12". The files that issue 12 changes too are written last in the first one: "Shared files last", over "Only list the files" and "All of A after 12".
62. **An entry may also hold the worktree, the task, the check to run again and the place in the queue, only as numbers or codes.** "Sì, solo codici", over "Solo il worktree" and "No, lascia così".
63. **The journal also says that a question is closed, and that an attempt has failed.** "Sì, entrambe", over "Solo la domanda" and "No, lascia così".
64. **When not even GitHub can tell whether an act happened, the owner's answer is written, closes the act and frees its thing.** "Sì, aggiungi", over "Rimanda alla 14" and "No, lascia così".
65. **After a stop, "it did not happen" is believed after 30 seconds.** "30 secondi", over "60 secondi".
66. **Meanwhile only the PR or the issue in doubt waits, and the rest goes on.** "Sì, scrivilo", over "No, lascia così".
67. **An act whose end could not be written is closed as soon as the journal can be written again, with no new start.** "Sì, aggiungi", over "No, lascia così".
68. **An act that has ended is compared with GitHub whenever GitHub is read.** "Quando si legge GitHub", over "Tutte, a ogni avvio" and "Prima di usarla".
69. **An act that has ended is never done again by itself**, even if GitHub no longer shows it. "Sì, mai da sola", over "Decide ogni issue".
70. **When the program cannot find out whether another engine leads the journal, the page still opens and says that the journal cannot be used.** "Open the page", over "Engine does not start".
71. **One yes can be followed by acts of more than one kind**, such as an update from the base and then the merge. "Fix it now", over "Leave it to issue 18".
72. **A yes that can never hold again is closed, and not asked about any more.** "Close them now", over "Leave it to issue 18".
73. **Many acts of one kind after one yes are not covered, and it is written.** "Write the limit", over "Build it now". [Issue 16](https://github.com/m-bonanno/monster-oven/issues/16) needs them, for a commit for each task.

## The profile of a repository, 31 December 2026

Asked while [issue 12](https://github.com/m-bonanno/monster-oven/issues/12) was prepared, each with a recommended answer. The answers in English were given to questions asked in English. Built with [issue 50](https://github.com/m-bonanno/monster-oven/issues/50) and, for the variables and the statistics of `gh`, with [issue 49](https://github.com/m-bonanno/monster-oven/issues/49).

74. **Where GitHub does not allow required checks, the owner chooses in the profile which ones count.** "Li scelgo nel profilo", over "Tutti verdi" and "Niente verde".
75. **A repository can be taken off Monster Oven.** Asked "Tengo nella issue 12 anche il pulsante per togliere un repository da Monster Oven?", they answered "Sì, tienilo".
76. **The engine also receives the variables that `gh` needs to be found and to keep its own files.** "Yes, allow them", over "Only the sign-in one".
77. **The profile also names the protection settings that Monster Oven does not handle.** "Yes, name them", over "Only whole rules".
78. **Five fixes, approved together: "Yes, all five".** Three change what the app does: a profile cannot be confirmed when no way of merging is left; the workflows that GitHub adds by itself do not count; a conflict that GitHub is still working out is said to be not known yet.
79. **CodeQL's "Analyze" checks are not proposed.** "Non li propone", over "Li conta".
80. **`gh` sends no usage statistics for Monster Oven's calls.** "Sempre spente", over "Come sceglie la persona".
81. **The variables of a proxy are passed on to `gh`.** "Sì, passale", over "No, per ora".
82. **A release workflow that is turned off on GitHub cannot be chosen, and is said to be off.** "Non si può scegliere", over "Si può, senza avviso" and "Lascia così".
83. **A profile can be confirmed when GitHub gives an answer that Monster Oven does not know**, and the page says that the branch could forbid some way of merging. "Si può confermare", over "Non si può".
84. **When the base branch is changed in the form, the choices that no longer hold are emptied**, the checks added for the old branch too. "Sì, si svuotano", over "Restano, con un avviso"; and the same for the checks, over "No, restano".
85. **The page says that GitHub could refuse the merge only for a rule that can stop it.** "Solo se può fermarla", over "Togli le tre regole" and "Lascia così". The rule that asks Copilot for a review is treated in the same way: "Sì, aggiungila".
86. **The App of a required check is shown by its name when it has been seen, and by its number otherwise.** "Nome, se si è visto", over "Sempre il numero" and "Non mostrare l'App".
87. **When `gh` cannot read its own configuration, the page says that `gh` does not start.** "Che gh non parte", over "Lascia così".
88. **A release workflow counts as one that starts after a merge only when it starts for the base branch of the profile.** "Sì, guarda i rami", over "No, lascia così".
89. **Issue 12 is made in four PRs.** Asked "Dividiamo la issue 12 in quattro PR?", they answered "Sì, quattro PR", over "Una PR sola".

## After the profile, 31 December 2026

90. **A repository with no required check can be merged with the owner's yes.** Asked "se un repository non ha controlli obbligatori, la sua PR si può unire con il tuo sì e basta?", they answered "sì, si può unire con il mio sì". Only when it is known that none is required. For [issue 18](https://github.com/m-bonanno/monster-oven/issues/18).
91. **When GitHub does not say which checks are required, the PR waits.** Asked "Se non si sa quali controlli servono a una PR, puoi unirla lo stesso?", they answered "No, aspetta", over "Sì, decido io". For [issue 18](https://github.com/m-bonanno/monster-oven/issues/18).
92. **The page's titles start with the font Bricolage Grotesque, and the font can be chosen in the settings.** Asked "Va bene Bricolage Grotesque come carattere di partenza?", they answered "Sì, va bene Bricolage Grotesque"; and before, "fallo anche scegliere come impostazione". For [issue 20](https://github.com/m-bonanno/monster-oven/issues/20).
93. **With large text, buttons and labels stay on one line, as ViraUI makes them.** Asked "Con i caratteri grandi, i pulsanti di ViraUI possono andare su due righe?", they answered "No, resta ViraUI". For [issue 20](https://github.com/m-bonanno/monster-oven/issues/20).
94. **The button that sets a damaged journal aside is "Metti da parte".** "Sì, accorcialo", over "Metti da parte e ricomincia". For [issue 13](https://github.com/m-bonanno/monster-oven/issues/13).
95. **While the journal cannot be read, three stations say "Non si sa" under the notice.** Asked "Quando il diario non si legge, sotto l'avviso tre stazioni dicono «Non si sa». Ti va bene?", they answered "Sì, va bene". It is built with [issue 20](https://github.com/m-bonanno/monster-oven/issues/20).
96. **While a repository's rules wait to be confirmed again, a session already at work finishes, and nothing new begins.** "Sì, chi sta già lavorando finisce", over "No, si ferma". Its merge still needs the owner's yes. For [issue 12](https://github.com/m-bonanno/monster-oven/issues/12).
97. **The words of the pages that add a repository and show its profile stay as they were proposed**, with the notice for a list that is not whole: "Questo elenco non è completo: un'organizzazione chiede di accedere con il suo single sign-on, e finché non lo fai GitHub non mostra i suoi repository." Asked "Le parole nuove della pagina ti vanno bene?", they answered "Sì, vanno bene", over a shorter notice. Built with [issue 50](https://github.com/m-bonanno/monster-oven/issues/50).
98. **Names of files, code and what a script prints are always in English, in private folders too.** "in inglese sempre nomi e codice [...] scrivilo come regola strict". Asked whether to add it to `CLAUDE.md`, they answered "Sì, aggiungila", over "No, lascia così".

## The issues and the pull requests, 31 December 2026

The first two were asked with the plan of [issue 51](https://github.com/m-bonanno/monster-oven/issues/51), each with a recommended answer. The page says what is said here since that issue.

99. **Until [issue 52](https://github.com/m-bonanno/monster-oven/issues/52), a pull request (PR) can be called green by the rules that the owner confirmed, even if they have changed on GitHub since.** Asked "Se le regole di un repository cambiano su GitHub dopo la tua conferma, può restare scritto «Verde» secondo quelle vecchie?", they answered "Sì, vai" to the plan and its recommended answers. The page says which rules it follows. This ended with issue 52: a check that GitHub requires now counts at once, beside those confirmed.
100. **For now a PR whose test merge has checks of its own on GitHub is "Non si sa".** Asked "Avevi scelto di contarli. Per ora posso scrivere «Non si sa» in quei casi?", they answered "Sì, vai" in the same way. It sets aside, for now, an earlier choice of theirs, made while issue 12 was prepared and not logged here before: to count them, "Yes, like GitHub", over "Last commit only". That choice comes back when a PR of their repositories is seen with such checks, and at the latest with [issue 18](https://github.com/m-bonanno/monster-oven/issues/18): before anything is merged, it has to be known how GitHub judges them.

These were asked while [issue 12](https://github.com/m-bonanno/monster-oven/issues/12) was prepared, and are built with [issue 51](https://github.com/m-bonanno/monster-oven/issues/51). The answers in English were given to questions asked in English.

101. **The two stations have plain lists, only to be read**: the titles of the open issues, and the open PRs with the state of their checks. "Elenchi semplici", over "Solo i numeri" and "Solo il profilo".
102. **When a workflow runs twice on one commit, its latest run counts.** "Only the latest run", over "All runs must pass".
103. **When a push and its PR each start the same workflow, both runs must pass.** "Yes, both must pass", over "Only the latest".
104. **A required check that ends as "action required", "stale" or "startup failure" makes the PR red.** "Yes, red", over "A state of its own".
105. **A PR whose required check has not started waits, and the check is named.** "Waiting, for now", over "Blocked, at once". "Blocked" comes with [issue 17](https://github.com/m-bonanno/monster-oven/issues/17).
106. **While GitHub is still making the test merge of a PR, it is not called green.** "Non si sa ancora", over "Vale l'ultimo commit".
107. **When GitHub requires a check that only one of its own setups has answered, such as CodeQL's, the state is not known.** "Non si sa", over "Resta 'in attesa'".
108. **When it is not known which checks GitHub requires, a PR is never green.** It is red if a known one failed, it waits if a known one has not answered, and otherwise it is "Non si sa". "Non si sa", over "Contano quelli scelti da te".
109. **A repository that is renamed or moved keeps its profile.** "Yes, keep it", over "Confirm it again".
110. **An issue or a PR opens on GitHub, in the person's own browser.** "Sì, tienilo", over "No, toglilo".
111. **The page has no button to read again: it reads by itself about every minute.** Part of the plan that they answered with "Sì, vai".

## A lighter flow, 31 December 2026

Asked after the drawings of the page were tried with three simulated users, who are not real people.

112. **When sending a PR back, the owner chooses each time between a small correction and a full round.** Asked "Una correzione piccola a una PR può saltare il piano nuovo, se lo scegli tu?", they answered "Sì, scelgo io", over "No, resta così". It changes decision 29. A small correction goes straight back to Work, with no new plan. The proof, the review, the checks and a new yes to the merge stay. If it turns out to be larger, the session stops and a plan is proposed. For [issue 18](https://github.com/m-bonanno/monster-oven/issues/18).
113. **The owner reads the issues that come out of an idea before they go to GitHub.** Asked "Vuoi leggere le issue nate da un'idea prima che vadano su GitHub?", they answered "Sì, prima le leggo", over "No, creale subito". It replaces decision 31. At the end of the interview the page shows the title and the text of each one, and the owner creates them with one button or says what to change. The search for private data stays, and none starts by itself. For [issue 32](https://github.com/m-bonanno/monster-oven/issues/32).
114. **The first page has every move in the card's menu, and dragging comes after it.** Asked "Facciamo la prima pagina con il solo menu, e il trascinamento dopo?", they answered "Sì, prima il menu", over "No, tutti e due". It narrows decision 19 for this part only. The cards still move by themselves as the work goes on. For [issue 20](https://github.com/m-bonanno/monster-oven/issues/20), then [issue 57](https://github.com/m-bonanno/monster-oven/issues/57).

## The page as it was drawn, 31 December 2026

115. **The page of the drawing comes before the two languages.** Asked "Subito dopo la 51 facciamo la pagina come il mockup, prima delle lingue?", they answered "Sì, prima la pagina", over "No, prima le lingue". It is [issue 59](https://github.com/m-bonanno/monster-oven/issues/59), the first part of [issue 20](https://github.com/m-bonanno/monster-oven/issues/20), and comes before [issue 58](https://github.com/m-bonanno/monster-oven/issues/58).

**The next four are not the owner's answers.** They are the recommended ones, taken with the plan of [issue 59](https://github.com/m-bonanno/monster-oven/issues/59) while the owner was away. They had told the session that leads the others: "tu continua a rota, sempre tutto quello che è recommended e non ti fermare orchestra le sessioni". Later the same day they were told the four in short, and that they can change them later. They answered "Sì, unisci la 61 e vai avanti senza bloccarti", and changed none. They were not asked to confirm them one by one, so these stay recommended answers.

116. **Every open PR stays in "Controlli", the green ones too.** Recommended over showing the green ones in "Il tuo OK", as in the drawing: there they would seem ready to be approved, and nothing can be approved before [issue 18](https://github.com/m-bonanno/monster-oven/issues/18).
117. **A station shows its first cards, and a button opens a panel with all of them.** Recommended over a station that scrolls inside. The plan said five issues. They became three once the page was seen in the window's first size, where five pushed the PRs out of sight. The PRs are five, those with a problem first.
118. **The page opens on "Tutti", or on the only repository there is.** Recommended over the last one looked at.
119. **A PR in conflict says so first, and its checks are only told beside it.** Part of the same plan: "Così non si può unire. I controlli sono passati", never "Verde".

## Two languages, and what must be there first, 31 December 2026

120. **The app speaks English and Italian, and starts in English.** "abbiamo previsto cambio lingua>?????? default inglese.....". Asked "Metto inglese e italiano, con l'inglese di partenza, subito dopo la 51?", they answered "Sì, dopo la 51", over "No, alla fine". The page of the drawing then came first (decision 115). It is [issue 58](https://github.com/m-bonanno/monster-oven/issues/58).
121. **A move always starts the same skill.** "deve partire PER FORZA la skill refine-ticket". Asked "Scrivo questa regola rigida nelle issue 15, 16 e 57?", they answered "Sì, scrivila". The program checks that the skill is there and sends its command. If it cannot, it stops and says so. For [issue 15](https://github.com/m-bonanno/monster-oven/issues/15), [issue 16](https://github.com/m-bonanno/monster-oven/issues/16) and [issue 57](https://github.com/m-bonanno/monster-oven/issues/57).
122. **agent-toolkit has to be installed before any work on a repository, and ViraUI's skills only where ViraUI is used.** "agent-toolkit e viraui devono essere per forza installati prima di cominciare a lavorare su una repo". Asked then "ViraUI obbligatorio solo nei repository che lo usano?", they answered "Sì, solo lì", over "No, sempre". For [issue 14](https://github.com/m-bonanno/monster-oven/issues/14) and [issue 22](https://github.com/m-bonanno/monster-oven/issues/22).
123. **Buttons can install them in each repository, and the page says whether they are there.** "Potremo anche fare dei bottoni per installarli su ogni repo e verificare che siano installati o no". For [issue 22](https://github.com/m-bonanno/monster-oven/issues/22) and [issue 44](https://github.com/m-bonanno/monster-oven/issues/44).
124. **Three easy changes that came out of the trial with three simulated users**, who are not real people. Asked "Scrivo i tre cambi facili nelle issue 18, 20 e 21?", they answered "Sì, scrivili". The repair of a red base comes first in what waits for the owner ([issue 20](https://github.com/m-bonanno/monster-oven/issues/20)). The files changed, and how to try the change, are shown before the yes ([issue 21](https://github.com/m-bonanno/monster-oven/issues/21)). A PR that waits for a colleague says so ([issue 18](https://github.com/m-bonanno/monster-oven/issues/18)).

**The next four are not the owner's answers.** They are the recommended ones, taken with the plan of [issue 58](https://github.com/m-bonanno/monster-oven/issues/58) while the owner was away. The owner has still to see them, and can change each one.

125. **It starts in English on an Italian computer too.** Recommended over following the language of the system, since decision 120 says English.
126. **The language is chosen at the bottom of the sidebar**, or beside the button that adds where the page is narrow. It moves to the settings with [issue 44](https://github.com/m-bonanno/monster-oven/issues/44). It is not on the pages that add a repository, show its profile, or say that the engine has stopped: they follow what was chosen.
127. **In English a day is "31 Dec", and the time has 24 hours.** Recommended over "31/12", which is not read in the same way everywhere.
128. **The stations in English are those of [the flow](./flow.md)**: Issues, Preparation, Work, Checks, Your OK, Merged and released.

## A profile that changes on GitHub, 31 December 2026

**The next four are not the owner's answers.** They are the recommended ones, taken with the plan of [issue 52](https://github.com/m-bonanno/monster-oven/issues/52) while the owner was away. The owner has still to see them, and can change each one.

129. **The rules of each repository are read again at the start, then before five minutes have passed.** Recommended over reading them each minute with the issues and the PRs, which would take four times as many requests.
130. **What the owner decides has to be chosen again when it changed**: the way of merging, and when a version comes out. Recommended over keeping the old choice, which was made for other rules. The other choices stay.
131. **A repository to confirm again has a padlock in the list and a notice above the stations**, whose button opens its profile with "Prima" and "Adesso". It follows the drawing. The drawing shows the changes alone: here the rest of the profile is under them, on the same page.
132. **What GitHub said last is kept in the file of the profiles**, beside what was confirmed. So a mark is still there at a start with no network.

## The journal in the app, 31 December 2026

133. **The words that say why the journal cannot be used, and its two buttons, "Metti da parte" and "Riprova", are those that the owner approved in Italian** while [issue 13](https://github.com/m-bonanno/monster-oven/issues/13) was prepared. They are in the page as they were approved.

**The next three are not the owner's answers.** They are the recommended ones, taken with the plan of the second PR of issue 13 while the owner was away. The owner has still to see them, and can change each one.

134. **In English the same notices say the same things**, and the buttons are "Set aside" and "Try again".
135. **The notice is above the stations, and not on the pages that add a repository or show its profile.** Recommended over showing it everywhere: those pages do not use the journal, and lead back to the stations.
136. **The app is killed for real at each step of one made-up act, one kill after the other.** Recommended over a new act for each step, and over two ways of killing at each: it proves the same with fewer starts. The rules under it are already proven one by one.

## The first sessions, 1 January 2027

**These are not choices made one by one.** With the plan of [issue 14](https://github.com/m-bonanno/monster-oven/issues/14) two questions were put to the owner. They answered: "Decidi te, tutto recommended. [...] Io voglio poter cominciare a progettare i miei progetti attraverso Monster Oven. Quindi vai avanti, prendi decisioni buone, sagge, orchestra tutto. Ti lascio il timone, non fare errori." So the recommended answers were taken. Then they added: "No, ma fai le cose fatte per bene, non importa, basta che le fai per bene e pensa a veramente tutto."

137. **Closing the window suspends the sessions at work, and they go on when it is opened again.** Recommended over going on hidden: nothing uses the person's Claude plan while the program looks closed.
138. **Short trials with a real session may use the owner's Claude plan.** The sign-in in the container is done by the owner alone.
139. **The session in its container comes first, then the interview of [issue 32](https://github.com/m-bonanno/monster-oven/issues/32), then the rest of issue 14.** So the owner can begin to plan their projects before the queue is there.
140. **One session works at a time until the queue comes.** Recommended, since two would share one sign-in and could lose it ([ADR 0006](../adr/0006-a-session-in-its-container.md)).
141. **A session in its container reaches Claude and nothing else of the network.** Recommended for the interview, which only reads. What a session at work has to reach is settled with [issue 16](https://github.com/m-bonanno/monster-oven/issues/16).
142. **Claude Code and agent-toolkit are in the container at fixed versions, put there as their authors propose.** Recommended over taking the newest each time: what a session follows never changes by itself.

## An idea becomes issues, 1 January 2027

**These are not choices made one by one.** They are the recommended answers, taken on the same words as the first sessions above. The owner has still to see the drawing of [issue 32](https://github.com/m-bonanno/monster-oven/issues/32), and can change each one.

143. **"Nuova idea" is beside the name of the repository, and the ideas in progress are above the stations.** Recommended over a station of their own: there is a card only once there is an issue.
144. **Several ideas can be open, and Claude works on one at a time.** The others wait, and say so.
145. **The person can stop the questions when they want**, and read the issues made with what was decided until then. What was not confirmed is marked as provisional in the issue.
146. **The questions are in the language of the idea, and the issues in the one of the repository's own issues.** The person can ask for another in words. The first half is not so any more: decision 291.
147. **What was said is kept on this computer until the idea is done or thrown away.** Recommended over keeping it for later: the issue holds what was decided.
148. **When private data is found, nothing is created, and the page offers to take it out or to say that it is not private.** The yes counts for that text only.
149. **When GitHub refuses an issue, the ones before it stay, and the ones after it wait.** The button creates those that are missing.
150. **The interview uses Opus**, as [the flow](./flow.md) says. Where the plan does not have it, the page says so. It does not choose a lesser one by itself.

## The first whole run, 1 January 2027

After seeing another software factory that already goes from a request to the merge, the owner was asked "Faccio prima un giro completo, da una issue semplice fino alla PR aperta, e sposto dopo il resto della coda?".

151. **The first whole run comes before the rest of the queue**: [issue 69](https://github.com/m-bonanno/monster-oven/issues/69), then [issue 70](https://github.com/m-bonanno/monster-oven/issues/70), one small issue up to an open PR, started by a button, one at a time. Then the rest of [issue 14](https://github.com/m-bonanno/monster-oven/issues/14) and [issue 15](https://github.com/m-bonanno/monster-oven/issues/15). "Sì, prima il giro", over "No, ordine di oggi". It changes the last part of decision 139.

## The queue, 1 January 2027

**These are not choices made one by one.** The first three were told to the owner as recommended, for issue 14, and they answered "vai avanti" without naming them. The others are the recommended answers of [issue 69](https://github.com/m-bonanno/monster-oven/issues/69), which the owner has still to see. They can change each one.

152. **When a repository goes "to confirm again", a session at work ends the step it is doing, then the next step, the new starts and the merges wait.** Recommended.
153. **Two sessions at once need two sign-ins to Claude, one for each place.** The second is made only if the owner wants it. Recommended.
154. **What cannot be proven before code is written moves to [issue 16](https://github.com/m-bonanno/monster-oven/issues/16)**: heavy test suites one at a time, one session for each worktree, work not saved that is kept after a kill. Recommended.
155. **"Prossime" is one list, with one order for all the repositories.** Recommended over an order for each: the places at work are shared. When one repository is shown, each card keeps its place among all. A line then says that the order is one, and where all of it is.
156. **The text that is read and kept is the title and the description, not the comments.** The page says so. All of it is shown as it is written, what GitHub hides too: it is what a session will read.
157. **An issue is full unless the person says short.** "Someone else" is whoever is not the account that `gh` is signed in to. When GitHub does not say who wrote it, it is full.
158. **An issue whose text changed stays marked as changed until it is read and put in "next" again**, or closed, also if the old text comes back. Recommended: the person has to know that it lost its place. It comes first in "to triage", so that the notice is seen.
159. **An issue can be put in "next" while its repository is "to confirm again".** Nothing starts from there, so nothing can go wrong.
160. **While the journal cannot be used, what comes next cannot be changed.** It is a yes, like those that the journal will hold.
161. **Each of the two lists of the station shows two cards, and the rest in a panel.** Three, as before, pushed the stations below out of the window.
162. **A repository that is taken off takes its issues out of "next", and the question before it says how many.** Added again, it starts with none there. Recommended: a yes to an old text should not come back by itself.

## The first part of the first whole run, 1 January 2027

**These are not choices made one by one.** They are the recommended answers of [issue 70](https://github.com/m-bonanno/monster-oven/issues/70) and [issue 72](https://github.com/m-bonanno/monster-oven/issues/72). The first three were told to the owner as recommended, and they have not answered on them. They have still to see the others. They can change each one.

163. **The first whole run is made on Monster Oven itself**, with a small correction.
164. **The program proposes the checks that are written in the repository, and the owner confirms them once, in the profile.**
165. **An issue that cannot have a test, like a text, does not start for now**, and the page says why.
166. **A try runs all the checks, also after a red one.** Recommended over stopping at the first: the owner sees everything that is wrong at once.
167. **A try uses the last commit of the base branch of the profile**, and the page says which one.
168. **One try at a time, for all the repositories.** The computer has other work to do.
169. **The limits are 15 minutes for a check, 10 for the packages, 5 for the copy.** A check that goes beyond is red, and the page says that its time is over.
170. **The result of a try and the end of what a check printed are kept until the program closes, and never written on the disk.** Recommended over keeping them: what a check prints can hold anything.
171. **The install scripts of the packages never run.** A repository that needs them cannot be tried for now. Recommended over asking each time: they are the code of many others.

## Ideas after the first testers, 1 January 2027

**These are not choices made one by one.** They are the recommended answers, taken with [issue 76](https://github.com/m-bonanno/monster-oven/issues/76) on the same words as the first sessions above. The owner has still to see them, and can change each one.

172. **Taking a repository off stops its ideas and does not delete them.** Recommended over deleting them, since what was written would be lost with one press. Nothing more of them is created on GitHub, and the question of "Togli" says so.
173. **After the repository is added again, an idea goes on only when the person presses.** Recommended over going on by itself: a yes that was given before "Togli" does not count any more.
174. **An idea can be moved to another repository, until one of its issues is on GitHub.** Claude reads the other repository and prepares the issues again from what was decided. It is offered where the idea cannot go on: the repository was taken off, GitHub does not find it, or it is too large.
175. **What is written and not sent is kept on this computer as it is written**: a new idea, an answer, a change. Recommended over asking before leaving the page, which a kill does not wait for.
176. **The issues stay on the page when a change cannot be made**, with the words of the change, and can be created as they are.
177. **While the program waits for GitHub, the page says for what**: an answer that is slow, half a minute to be sure after an interruption, or a GitHub that cannot be reached.
178. **Closing the window of the sign-in ends the sign-in.** Recommended over leaving it open unseen.

## The page of the checks, 1 January 2027

Recommended too, with [issue 72](https://github.com/m-bonanno/monster-oven/issues/72), and not yet confirmed.

179. **The checks have a page of their own, reached from the menu of the repository and from its profile.** Recommended over a part of the profile: it changes while the person looks at it.

## The second part of the first whole run, 1 January 2027

**These are not choices made one by one.** They are the recommended answers of [issue 79](https://github.com/m-bonanno/monster-oven/issues/79), and the owner has still to see them. They can change each one.

185. **The checks that count run on a copy that Claude cannot reach.** Recommended over running them where Claude works: what it says, or leaves behind, proves nothing.
186. **A repository needs a confirmed check named `test`**, or one that begins so. Without it nobody can see a test fail, and no issue starts.
187. **It is Claude that says that an issue cannot have a test, before it writes anything.** The program cannot tell it from the text. The work stops there, and the page says why.
188. **Claude gets two tries for the test and two for the change.** After the second the person decides. "Resume" gives two more.
189. _Narrowed by 371._ **A small issue is at most 10 files and 400 lines.** Beyond that the work stops, and the change can be read. A file that is not text stops it too, since nobody can read or count what changed in it.
190. **The whole `package.json` is a file that Claude must not touch**, not only its scripts. Recommended: a new package is the owner's to choose. Links, files that become programs, what runs at a commit and `CODEOWNERS` are the same.
191. **The test that was seen to fail is put back as it was, if the change touches it.**
192. **After a pause, a limit or a kill nothing goes on by itself.** The card stays in Work with "Resume". One that is resumed, or answered, while another is at work waits for its turn, in the order of the presses.
193. **What only waits for the owner holds no place**: a work that is paused, that asks, that could not go on, or that is ready. So another issue can start. It is decision 49 for a pause, and the flow already says it of a question. One is at work at a time.
194. **No issue starts while the checks of a repository are being tried**, nor the other way round: the computer has other work to do. An issue that an open PR closes already can start, and the page names that PR first: whether it is still to do is for the person to say. Since decision 300 that is asked before, when the issue is put in "next".
195. **A turn of Claude on an issue has 30 minutes.** An interview has 15.
196. **The lines that changed are kept on this computer with the work, and deleted with it.** What a check printed is never written on the disk.
197. **Decision 50 is kept to the letter: "Stop" sends the issue back to "to triage", and deletes nothing.** So it asks nothing before. The works that were stopped are listed under the cards of Work, where each can be read and thrown away, also when its issue is closed on GitHub: none is left where nobody can reach it.
198. **An issue that is started again and has such a work asks where from**: "Go on from there", or "Begin again", which deletes what was done and says so first. With another text, another base branch or other checks, or when the work had ended with no way on, only the second is offered, and the page says why.
199. **"Throw the work away" is a choice of its own, never part of a stop.** It is offered when nothing of that work goes on, and asks once more, because what it deletes cannot be brought back.

After the first reading of its PR:

230. **When the text, the base branch or the checks become others while an issue is at work, it stops and says which.** It cannot be resumed: it is stopped, and the new text is read in "to triage". Recommended for now over asking whether the change is a detail, as [the flow](./flow.md) will: a small issue is quick to begin again.
231. **If the person takes away the file of the works, what Claude did is deleted at the next start.** Recommended, since nobody could reach it any more. The page says so first. As long as the file is there and cannot be read, nothing is deleted.

## The third part of the first whole run, 1 January 2027

Recommended answers of [issue 85](https://github.com/m-bonanno/monster-oven/issues/85), taken while the owner was away. They have still to see them.

232. **The review has one round, and a container of its own.** Recommended for a small issue over the three rounds of [the flow](./flow.md), which cost more than the change. Its corrections are tried by the program, as any other change.
233. **All the checks run once more after the review, also when it changed nothing.** Recommended: it costs the time of the checks, and "the last version was seen to pass" is then always true.
234. **When the review leaves something serious, the owner chooses**: to have it corrected, to go on all the same, or to stop. Going on is written in the text of the pull request, as a thing that was left.
235. **How it was tried is written by the program, and never by Claude**, under Claude's text, with what was not verified. It is in Italian when the text is, and in English otherwise.
236. **The text does not say which program wrote it.** Recommended, since whether to say it is the owner's choice: the line that the skill adds is taken out.
237. **The text cannot be changed in the app yet.** It is read there before anything leaves the computer, and can be changed on GitHub after. Recommended for now.
238. **A change that was ready before there was a review goes to the review when it is resumed**, and not by itself.

## The tests from end to end, 1 January 2027

**The owner asked for these tests, and left the tool to the team.** What follows are the recommended answers of [issue 80](https://github.com/m-bonanno/monster-oven/issues/80), not the owner's words. The owner has still to see them, and can change each one.

215. **The tool stays Playwright.** Recommended over Cypress, which drives pages in a browser: this is an Electron program, and Playwright drives it in the gates already.
216. **The whole way is tried twice, not four times**: in Italian in a wide window, and in English in a narrow one. Recommended, since each language and each width is there once, and each takes about twenty seconds.
217. **Of a test that fails, a picture of the window and what its page logged are kept, and the log of the app itself is not.** Recommended, since anybody can download them: that log is about the computer it runs on. Paths are taken out of both, and a test with the real GitHub keeps nothing.
218. **They stay on GitHub for 14 days.** Recommended over the 90 that GitHub proposes: a failure is looked at soon or never.
219. **The gates may take twenty-five minutes, no longer ten.** Recommended, and not yet seen by the owner. It was fifteen at first, since Windows was already over eight. Then Windows took 14 minutes and 58 seconds on [PR 84](https://github.com/m-bonanno/monster-oven/pull/84), eleven of them for the tests of the real app: a slow computer of GitHub would have stopped a good change.

## The stations say only what is true, 1 January 2027

Recommended answers of [issue 77](https://github.com/m-bonanno/monster-oven/issues/77), taken while the owner was away. They have still to see them.

200. **A PR is in "Your OK" when its checks are green and nothing is missing but the person.** So is one with no required check, which the page says. Any other stays in Checks, and says what it waits for.
201. **A PR that misses the approval of someone else is in "Your OK" only when the person is an administrator of the repository**, with what is missing beside it. GitHub does not tell who may go past its rules, so the page says "if the rules allow it", and never that the merge will pass.
202. **A PR that waits for an approval which the person can give is in "Your OK".** The person's own PR is not: nobody approves their own.
203. **Until the app can merge ([issue 18](https://github.com/m-bonanno/monster-oven/issues/18)), the card in "Your OK" has a link to GitHub**, and no button that looks like a merge. Since [issue 92](https://github.com/m-bonanno/monster-oven/issues/92) it can: see 270.
204. **A station that is not built says "Questa parte non c'è ancora"**, on the first page too. "Nothing here" is only for one that was read and is empty.
205. **A value of a confirmed profile says "Confermato".** One that is not confirmed yet says "Proposto", in place of "Supposto", or "Scegli tu".
206. **A rule of GitHub that is not handled is told in plain words, with GitHub's name for it beside.** One that is not known says so, and still gives the name.
207. **When the saved profiles cannot be read, the page says to put back a copy, or to take the file away and add the repositories again**, and what is lost by that. It never takes the file away by itself.
208. **The label of a field starts at the edge of the field.** It is made of ViraUI's texts, as the names in the profile were already, because ViraUI's own label is set in by half a corner. None of its styles is changed.

## The text of an issue, 1 January 2027

**These are not choices made one by one.** They are the recommended answers, taken with [issue 78](https://github.com/m-bonanno/monster-oven/issues/78) on the same words as the first sessions above. The owner has still to see them, and can change each one. How it is made: [ADR 0009](../adr/0009-the-text-of-an-issue.md).

220. **The text of an issue is shown as it is meant, and with all that GitHub hides.** It changes how decision 156 is done, not what it asks: comments and HTML are there as they are written, and nothing is left out.
221. **What is pressed in a link is its address, written whole.** Recommended over a question before each link: there is nothing to confirm, and no words can stand for another address.
222. **A link opens on any site, if its address is `https://`.** Before, only GitHub's opened. The others are written and do not open.
223. **No picture is shown**, only its words and its address. Recommended, since loading it would tell its site that somebody is reading.
224. **A text that is too much to be drawn is shown with its signs**, as it is written, after three seconds at most.

## A change goes to GitHub, 1 January 2027

**These are not choices made one by one.** They are the recommended answers of [issue 86](https://github.com/m-bonanno/monster-oven/issues/86), taken while the owner was away. They have still to see them, and can change each one.

245. **A pull request opens when the owner presses, never by itself.** Recommended: what is public cannot be called back, and the owner reads the change first. The button says what goes, and under which branch.
246. **How a repository calls its branches and its pull requests is asked once, in its profile**: with a type before, such as `fix:`, or freely. One answer for both. It is proposed from the titles of the last pull requests. Without it an issue does not start.
247. **The pull request is ready at once, not a draft.** Recommended: the checks were green here, and nothing is merged without the owner.
248. **It starts from the commit from which the work began**, also when the base has moved on. Recommended over bringing it up to date: that would be a change that nobody has checked. GitHub says if they conflict. That answer is replaced: decisions 294 to 299 hold now.
249. **It is one commit, with the title of the pull request.** The branch ends with eight letters and numbers of the work's id, so that nobody else has one of that name.
250. **When something private is found nothing leaves, and the owner can say that it is not private**, as for the ideas. The place of each is shown.
251. **A file that is a program, or a link, does not go, and neither does one that GitHub's archive has written in.** The work stops, and names it. Recommended over sending it in another way: GitHub's call cannot say what such a file is.
252. **Once the pull request is in the list, the copies on this computer are deleted**, and the issue leaves "Next". Recommended: all of it is on GitHub, and their packages take a lot of space. The button says so before.
253. **The program deletes nothing on GitHub**, not even its own branch when what follows it was refused. The page says that it is there.
254. **For a red pull request the page says what to do on GitHub**: see what the check printed, run it again, put it right or close it. To send it back to Claude is another issue.
255. **The page names the GitHub account with which it goes out, and the press holds for that one alone.** Recommended: whoever has two accounts would else find out from the pull request. If `gh` is signed in to another one when the moment comes, it stops and says to which.

## The merge from the app, 1 January 2027

The owner's own words, in [issue 92](https://github.com/m-bonanno/monster-oven/issues/92): "voglio arrivare al punto che la pr è verde la mergio da Monster oven e mi parte la catena di rilascio beta". They also said yes to real merges by the app, in one repository made for the trial.

**What follows are the recommended answers, not the owner's words.** They have still to see them, and can change each one. How it is done: [ADR 0004](../adr/0004-github-through-gh.md) and [ADR 0005](../adr/0005-the-journal.md).

270. **The button on a card never merges: it opens the page of the PR, and the button in that page does.** The page says what the PR contains, its commit, its checks, what was skipped, and what usually comes out. It takes the place of decision 203.
271. **The yes goes to GitHub with the commit that was read**, so that GitHub itself refuses any other. Everything is asked again just before, and what is not known is not merged.
272. **A PR of the person, where only the approval of somebody else is missing, is merged past that rule**, when GitHub says that the account may. The page says so before the press, and the button too. With a required check that is red, missing or not known, GitHub is never asked to go past a rule. Nor when the PR has to be updated first, nor when the repository has other rules that the program cannot check, as a conversation to be resolved: then it is merged on GitHub, and the page says so.
273. **Where the account may not go past it, the PR waits for another person**, and has no button.
274. **One press is one request.** A yes that was cut, because the program was closed or GitHub did not answer, is never repeated by itself: GitHub is asked what became of it, and if nothing was merged the person says yes again.
275. **One merge at a time, in all the repositories.** Simpler than one for each, and a merge takes seconds. One that GitHub tells nothing of holds back only its own repository, until the person takes it off.
276. **A change is out when a tag holds its commit**, not when its own release is green. So one whose release failed is out with the next version that succeeds, and one whose release ended with no version is "merged", and nothing more. One whose release failed after its tag was pushed is said to have failed half way.
277. **What comes out is said before only as what usually happens**, and only where the repository uses semantic-release and something has come out of that branch before. Elsewhere the page says that it is not known.
278. **The last ten merged PRs of each repository are shown.** The first page tells at its top of a release that is at work or that failed, and for twelve hours of a version that is out, until its page is opened.
279. **A release that has not started an hour after the merge is not waited for any more.** The page says that GitHub shows none. Until then it is waited for.
280. **The page does not restart a release that failed.** It has the link to do it on GitHub, and a button that opens "New idea" with the address of what failed.
281. **The yes is also for one GitHub account**, and the page names it. When `gh` is signed in as somebody else at the press, nothing is merged, and the page says so.

## Trying the app as a person, 1 January 2027

**The owner said yes to [issue 87](https://github.com/m-bonanno/monster-oven/issues/87)**: a skill to try the app before a pull request. What follows are recommended answers, which they have still to see.

260. **The tests of the app and the app that a session tries wait for each other by themselves, in the order they came.** Recommended over a script that each session has to remember: the place in the row is held by the system, so one that is killed leaves it.
261. **An app that a session has opened to try closes after ten minutes with no act.** Recommended, since a forgotten one would keep all the others waiting.

## What is defended, 1 January 2027

Recommended answers of [issue 88](https://github.com/m-bonanno/monster-oven/issues/88), taken while the owner was away. They have still to see them.

265. **The page on what is defended is `docs/development/what-is-defended.md`.** `SECURITY.md` stays for who reports a problem, and the two are linked.
266. **Nothing is built against a program with the owner's own account, or an administrator of the computer.** So what the app keeps in its folder is not encrypted.
267. **Nothing is built for many users or for the internet**, until the phone comes ([issue 24](https://github.com/m-bonanno/monster-oven/issues/24)).

## The first steps, 2 January 2027

Recommended answers for [issue 107](https://github.com/m-bonanno/monster-oven/issues/107), which the owner has still to see.

290. **"Short" is chosen already, until Preparation is there ([issue 15](https://github.com/m-bonanno/monster-oven/issues/15)).** It changes decision 157 only until then. Recommended, since a full one cannot start today: a new person had an issue in "Next" with no button to begin it. "Full" says beside itself that it waits. One that the person chose full stays full, also when its text changes on GitHub and it is read again, and one by somebody else is always full.

## The language Claude speaks, 2 January 2027

Seen by the owner in the first whole run, with the app in English and an idea written in Italian ([issue 127](https://github.com/m-bonanno/monster-oven/issues/127)): "continua a parlarmi in ita se ho selezionato inglese? dobbiamo trovare il modo di fare un pre-prompt ogni volta dove gli si dice che deve parlarci inglese se selezioniamo inglese o viceversa", and "non mischierei italiano e inglese".

291. **Claude speaks to the person in the language chosen in the app**, whatever that of the idea, of the issue or of the repository. It is told at each turn. It takes the place of the first half of decision 146.

The next two are recommended answers, which the owner has still to see.

292. **What goes to GitHub stays in the language of the repository**: the issues, and the text of the pull request. So the review says twice what it left and what it did not try: once for the person, and once for the pull request.
293. **A question that is on the page already stays in the language in which it was asked** when another is chosen. The next one is in the new language. Recommended over asking it again, which would use the plan and could change the question.

## A change and a base that has moved, 2 January 2027

Seen in the first whole runs: issue 16 of the trial repository was begun while issue 11 was at work, and its pull request was in conflict as it opened ([issue 129](https://github.com/m-bonanno/monster-oven/issues/129)). The owner said "Sì, subito" to it, and then: "Voglio che i merge conflict li risolva claude eh".

294. **Claude solves the conflicts.** The person only presses, and answers when Claude asks which of two behaviours to keep. No page tells them to solve one by hand, or on GitHub.

These are recommended answers, which the owner has still to see. With the one above they take the place of decision 248.

295. **Before the pull request opens, a change is put on the base as it is now, and its tests and all the checks run again there.** Recommended over opening it as it is: its checks had passed on files that are not there any more.
296. **When nothing is in conflict no Claude is used, only the checks.** If they are red on the new base, it is as a conflict.
297. **After a conflict the change is read again by another Claude**, as after the first writing.
298. **The same press opens the pull request when the lines that change are those that the person has read.** If Claude had to solve something the work stops, shows it, and waits for another press.
299. **If the base moves again meanwhile it is tried once more, and then it is said.** What was done is kept each time, and a press tries again.

## An issue that has its pull request, 2 January 2027

Recommended answers for [issue 130](https://github.com/m-bonanno/monster-oven/issues/130), which the owner has still to see.

300. **While an open pull request closes an issue, the issue is neither in "to triage" nor in "next".** Its card is the one of the pull request, which says which issues it closes. Recommended: in both places the same work could be done twice. It holds for a pull request by anybody, so on a public repository a stranger can take an issue out of the lists until theirs is closed. The number of open issues at the top stays the one that GitHub counts.
301. **When that pull request is closed without a merge, the issue is to triage again**, also if it was in "next": it does not go back there by itself.
302. **Who wants it all the same says so once, when they put it in "next"**: the page names what is open, and the button says "all the same". Another pull request, opened after, takes it out again.
303. **An issue that Claude is at work on stays where it is** when somebody else opens a pull request for it. Recommended over stopping it: the person decides.

## A pull request that comes in conflict later, 2 January 2027

Recommended answers for the second part of [issue 129](https://github.com/m-bonanno/monster-oven/issues/129), which the owner has still to see.

304. **A pull request that comes in conflict later is solved with one press, and updated with no other.** Recommended over another press before it goes: nothing is merged without the owner, who reads it again then.
305. **Its page says, before the merge, that it was updated after the owner had opened it**, what Claude kept of the two sides, and what the second reading left.
306. **Only the pull requests that Monster Oven has opened.** Recommended: in another one there is the work of somebody, who may be at it now. Its card says so, and does not say to solve it by hand.
307. **The update is one commit more, and never a history written again.** If somebody else has put a commit there meanwhile, nothing is written: the page says it, and a press begins again from what is there.
308. **Such a work can be paused or thrown away, and not stopped.** Thrown away, the pull request stays as it is.
309. **A file in which the two versions cannot be seen side by side is named on the page**, with whether it is still there. A pull request with a file that is not text, is of the rules, or is a program or a link is not given to Claude at all, and the page says which.

## The app at a glance, 2 January 2027

The owner looked at the app as the person who uses it ([issue 126](https://github.com/m-bonanno/monster-oven/issues/126)), and left the choices to the designer: "Fai tutto quello che ritieni in quanto utilizzatore finale utile e pratico".

What follows is what the designer chose, so it is the owner's by that sentence. The first part is the way from an idea and an issue to their start ([issue 137](https://github.com/m-bonanno/monster-oven/issues/137)).

310. **A new idea opened from a repository is for that one, and does not ask for it.** It asks only from "All", or when what was begun there was for another one: that is not turned over in silence.
311. **No number outside the boxes, and no number of a place.** The order is seen, and it is still told to who listens to the page. A place is said by what is before it: "Before all the others", "After “…”". It takes the place of the number of decision 155: with one repository shown, the page says that the order is one for all.
312. **The sizes are called "Short" and "With a plan"**, in place of "Full", and the choice is "How Claude does it". What they are does not change.
313. **An issue can start from the page where it is read.** The first press only shows what happens, the second one starts it. It enters "Next" at that second press, so who goes back has changed nothing. "Next" stays, for what is done later.
314. **While Claude is at an issue, the page says so before the press**: which one it is, and that it can be paused.
315. **The place proposed for a short one is before those at the end that wait for a plan.** Behind one of them it would look blocked.
316. **Before a start the page says what happens in five parts**, in place of the steps with the names of the checks.

One is a recommended answer, which the owner has still to see:

317. **The card of an issue by somebody else says "Read, then choose"**, and not "Read, then start": without Preparation it cannot start. So GitHub is asked who wrote each issue of the list, in the read that was there already.

The second part is the first page ([issue 138](https://github.com/m-bonanno/monster-oven/issues/138)). The designer chose, under the same sentence:

318. **What waits for the person is at the top of the first page, always in the same place, also when nothing does.** First the questions, then what broke, then what is ready. Three at most, then a button for the others. The full buttons are only there: the cards below say "Your turn" and have none, and "New idea" is grey while something waits.
319. **Two signs, kept apart.** A diamond and "Your turn" say that it waits for the person. Yellow, red and green, each with its own icon and words, say how it goes. A station has the colour of its worst card, and counts what is in it. The diamond of "Your OK" is empty when nothing waits there.
320. **What goes on by itself is said under it, once, as "Meanwhile"**, with the way to it. How many there are is beside the title too, as what waits can fill the first screen. It takes the place of the notices of decision 278 for a release at work, and "Your turn" that of the one for a release that failed. The notice of a version that is out stays, and says how to try a beta.
321. **Every list shows three cards, and then a button**, also when one alone is left.

These are recommended answers for what the drawings do not cover, which the owner has still to see:

322. **Ideas are there too**: one that asks, that stopped or that is to be read is in "Your turn", and one that Claude is at is in "Meanwhile".
323. **Rules to confirm again are there once for each repository**, and not once for each of its pull requests.
324. **The number beside a repository is the one of its "Your turn"**, with the diamond, in place of the red count of what was broken. What is broken and not for the person, such as a pull request where the account cannot write, is not in it: it is the first card of its station, which is red and counts it.
325. **When something could not be read, the page never says that nothing is up to the person**: it says so only of what it could read.

The third part is the page of an issue at work and that of the finished work. The designer chose, under the same sentence:

326. **On the page of a work the title is what moves now, with its time.** Pause and stop are under it, before everything else. How long is left is said to be unknown.
327. **The steps are in five parts**, the same that are said before a start, and a sixth once it goes to GitHub. What goes on or broke is open, what went well is closed. A step that was not needed is not shown.
328. **Of a work that broke, the title is what does not pass**, and the page says that the project has not changed.
329. **The finished work is read first, and sent at the bottom.** In this order: what changes, what the second reading left, what it put right behind a button, what was not tried, the files, how it was done. Then the question, with what is to know first. At the top there is only the way down to it.
330. **"Put it aside" is the name of a stop for a work that does not go on.** With "Throw the work away" it is beside the finished work, under "Do you not want it?".

These are recommended answers for what the drawings do not cover, which the owner has still to see:

331. **The program counts for how long a work ran**, in one number more in its file. Only the time in which a step of it ran: what waited for an answer or for a place, was paused, or passed while the program was closed is not in it, and the page says so. Where that is not known it is left out: of a work that an older version began, and after a kill in the middle of a step.
332. **The time of a part is there only when each of its steps was done once.** Of one that is done again only the last time is known, and the sum would be too little.
333. **What the program does not know is not on the page**: which pull request went in meanwhile, the first of two tries with its checks, how many things were not tried.
334. **The text of the pull request is shown as GitHub draws it**, and not with its marks. What GitHub would hide, such as a comment, is shown all the same: it would go out.

The first real update of a pull request in conflict ([issue 143](https://github.com/m-bonanno/monster-oven/issues/143)) gave these recommended answers, which the owner has still to see:

335. **Claude's words on a solved conflict stay as they are**, and under them the page says that they are from before the second reading, with what that put right. Recommended over having Claude write them again: that is a step more for each conflict, and the words of the second reading are there already.
336. **While something is in "Your turn", the page does not say to start with an issue.** That Claude is not at work is still said.
337. **A closed environment that is there for another version is a state of its own**, and the page says why it asks to make it again. The old one is not deleted: another Monster Oven on the same computer can be using it.

The fourth part is a change asked for on a finished work ([issue 142](https://github.com/m-bonanno/monster-oven/issues/142)). The designer chose, under the same sentence:

338. **A finished work can be asked to be otherwise before it goes to GitHub**, in one field under the question whether to send it. Claude changes it, the checks and the second reading are done again, and the owner reads it again. Nothing goes to GitHub without a new yes.
339. **While something is written there and not asked for, the work cannot be sent**: it would go without it. The page says so, with a button that deletes the text.
340. **What was asked, what Claude answers and what has changed since come first**, and then all the work again. The page never says that it is done as it was asked: nobody has verified that.
341. **When Claude changes nothing it says why**, and the request can be opened as a new idea.

These are recommended answers, which the owner has still to see:

342. **Who does it is a new session of Claude, and not the one that made the change**: that one has files without what the second reading put right, so it would work on something that the owner has not read.
343. **One can go back to how it was also when the request went well**, until the work is sent, and not only when it did not work out.
344. **It is one step back, to before the last request.** What that request made is lost, and the page says so before the press. The words come back in the field. Where nothing was changed for the last request, the step is to before the last one that changed something, and the words of both come back.
345. **The requests have no limit of number.** The page shows the last one, and the others with how the work was done.

After two real works went to GitHub ([issue 145](https://github.com/m-bonanno/monster-oven/issues/145)), these are recommended answers, which the owner has still to see. Numbers 338 to 345 are those of [issue 142](https://github.com/m-bonanno/monster-oven/issues/142):

346. **The page of a work that went out stays until the person leaves it**, as it was when the pull request was opened, with its number and its lines. Recommended over going to the page of the pull request by itself: nobody is taken away from what they are reading. "Back" leads to the card of the pull request.
347. **The page says "that you had read" only to who had pressed to send the work before.** Only then it is known that there was something to read.

The second part of [issue 142](https://github.com/m-bonanno/monster-oven/issues/142) is a hint for Claude. The designer chose, under the same sentence as for 338:

348. **A work that stopped after two tries takes a hint for Claude**, in one field above "Resume", and so does one that Claude stopped because something blocks it. Left empty, all is as before.
349. **Above it is what does not go, in Claude's own words.** When Claude does not say it, the box is left out, and the steps say that it did not.

This is a recommended answer, which the owner has still to see:

350. **The program spends one short turn of Claude to have it say so**, of three minutes at the most, in which it can read and change nothing. Nobody can give a hint without knowing what does not go, and what a check prints is for programmers.

The installer for Windows ([issue 25](https://github.com/m-bonanno/monster-oven/issues/25)). The owner asked for it first ("Sì, prima l'exe"), and for the update from the app ("Un auto update tipo scia lo implementiamo?"). These are recommended answers, which the owner has still to see:

361. **No installer is published until Anthropic has said what is allowed**, neither on a release nor as a file of a workflow. Each one makes it on their own computer. What the owner asks Anthropic is theirs to send.
362. **The installer is not signed**, as long as the app is for the owner alone. To be looked at again before others use it.
363. **The installed app opens the data of the one started with `npm start`**, and never both at once. Removing the app leaves the data, the closed environment and the sign-in to Claude.
364. **An installer never closes an app that is open.** It asks the person to close it. Recommended over closing it, which would cut a work of Claude in half.
365. **The sidebar shows the version of an installed app.** Started from the code it shows none: there is no true one to say.
366. **A press on "Update" while Claude is at work holds**: the update goes in when the work has ended, the page says that it waits, and the press can be taken back. For the next parts of issue 25.

A request on a finished work cost it good tests, taken away to be within the limit ([issue 153](https://github.com/m-bonanno/monster-oven/issues/153)). These are recommended answers, which the owner has still to see:

371. **The limit of 10 files and 400 lines holds for the first work on an issue alone.** Not once something that the owner asked for is part of the work, nor for a pull request that is open already. Such a work is shown, with one line that says how large it has become.
372. **No test that passes is taken away or made weaker to be within a limit.** Claude is told so wherever it is told of the limit. If nothing else could go, the work stops and the owner is asked.
373. **Whether a test was lost is looked at by the second reading, and not judged by the program**, which would be wrong too often: a test that was renamed looks the same as one that is gone. The program gives it the lines that were taken out of the tests since the owner read the work.
374. **"Claude answers" is the answer to what the owner asked**, also when Claude was sent back after it. What the second reading put right later is said under it, as in 335.
375. **A work with lines too many to be shown asks for a new yes each time that the project has moved**: the program cannot tell that it is the one that the owner read.
