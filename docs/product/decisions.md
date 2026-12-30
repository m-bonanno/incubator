# Decisions of the owner

Settled in an interview on 30 December 2026, one question at a time. The owner's words are quoted as they gave them, in Italian: where they chose an option, the quote is that option's name.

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
19. **One delivery with everything in it.** "Tutto insieme". A trial of what is uncertain comes before it.
20. **The standards of the other projects.** "semantic release, analisi statica, tutto quanto, tutti gli standard possibili che ti vengono in mente anche sulla CI/CD e sul workflow".
21. **Its name is Monster Oven, and it is a game of making monsters.** "trova un modo per disegnare un logo e dare un nome al nostro progetto, che faccia capire che in qualche modo sia proprio questo il gioco, creare dei mostri." In English: "vorrei comunque sponsorizzare in tutto il mondo". "quando hai scelto il nome che me l'hai proposto, fai tutti i cambiamenti."
22. **The logo is approved by designers.** "fanne ovviamente più versioni e falle rivedere da dei designer che l'approvano o no." Five versions, two rounds, three reviewers with the role of designer: [`logo.svg`](../brand/logo.svg) is the one all three approved, with [`logo-small.svg`](../brand/logo-small.svg) at 32 pixels and below.
23. **The [flow](./flow.md) is approved, and the tasks of an approved plan follow one another by themselves.** Asked "Approvi il flusso, con i compiti che vanno avanti da soli dopo il tuo sì al piano?", the owner answered "Si". The merge still waits for their approval.
