# ADR 0008 — An issue done by Claude

- **Date**: 1 January 2027
- **Status**: proposed with the PR of [issue 79](https://github.com/m-bonanno/monster-oven/issues/79), the second part of [issue 70](https://github.com/m-bonanno/monster-oven/issues/70). The review and the text came with the third, [issue 85](https://github.com/m-bonanno/monster-oven/issues/85)

## Context

A session writes code for the first time. Claude has to run the tests while it works, and **its word that they pass is not a proof**. The packages and the checks are code that is not to be trusted ([ADR 0007](./0007-a-trial-of-the-checks.md)), and the container of a session has the sign-in to Claude and a road to its hosts ([ADR 0006](./0006-a-session-in-its-container.md)).

## Decision

**Two copies of the repository. Claude works on one; the program believes only the other, which Claude cannot reach.**

| Volume                                   | What it holds                                                                                                   | Who reaches it                                   |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `monster-oven-<mark>-issue-<id>`         | The files as GitHub gave them, kept with git, the packages as they were installed, and the copy that is checked | The program, and the checks for the last of them |
| `monster-oven-<mark>-<id>`, of a session | Claude's own copy with its packages, the plan, and what was said. The review and the text have one each         | Claude, and the program after it                 |

The files as they came and the packages as they were installed are in two folders that only the program reaches, `/work/base` and `/work/packages`: not even the checks do. There is no history in them, no remote and no credential.

**Each run of the checks starts from those two.** The copy that is checked is emptied, and made again from the files of the change and from the packages. A check can write where it runs, in `node_modules` too, since many tools keep a cache there: nothing of it is there at the next run. Without this, a first red try could change the program that runs the tests, and the second would be green with a changed one.

### The steps

`runs.ts` leads them. There can be several works, one for an issue at the most, and **one is at work at a time**.

1. **Before.** The issue is read again from GitHub: with another text it goes back to "to triage". Then the copy, the packages and the repository's own checks, as in a trial. If one is not green, Claude is asked nothing.
2. **The test.** Claude gets a copy and a plan of two tasks, and the command `/execute-plan-tasks … 1.1`. When its turn ends, the program reads what changed, puts it in the other copy and runs the tests there. They have to be red.
3. **The change.** The same session, with task `1.2`. The tests that were seen to fail are put back as they were. Then all the checks run on the other copy, and have to be green.
4. **The base.** The program asks GitHub whether the base has moved since the work began. If it has, the change is put on it as it is now: see below.
5. **The review.** A new session, with a copy of its own, and nothing of what was said before. Its command is `/self-review autoaccept`: one round, which puts right what it finds.
6. **All again.** The program reads what the review left, with the same limits. If the tests are others, it takes them alone, puts them on the files as they came, and has to see them fail. Then all the checks run on the whole change, whether the review touched it or not.
7. **The text.** Another new session, with `/handover`, writes the title and the text of the pull request. Then the change is ready, and nothing has left the computer.

**What did not go well goes back to Claude once, with what was seen.** The second time the person sees it: see [below](#what-did-not-go-well-twice). Each session has one skill, and the program looks for it before it sends the command. The plan, and the issue as the review reads it, are written by the program from a fixed text: the issue is in them as a quotation. Sonnet writes, and Opus reviews (decision 32).

### A base that has moved

Two issues of one repository, one after the other, often touch the same files. So the program looks at the base twice: before the review, which then reads the change once, already on the new base, and at the press that sends it ([ADR 0010](./0010-a-change-goes-to-github.md)).

- **The files of the base as it is now come as the first ones did**, with their packages, and its own checks run with nothing changed. If one is red it is not the fault of the change: the work stops, and says so.
- **Git puts the change on them**, in the folder that only the program reaches (`copies.ts`), from what was there before, what is there now and the change. No setting, hook or attribute of the repository is read, as for the rest. The files of before stay there by their name, so what is cut in the middle is done again from them. Only when it is whole does `run.json` name the new base.
- **With no conflict no Claude is used.** At the press the program sees the tests fail again without the change, and all the checks pass with it.
- **A conflict is solved by Claude, never by the person.** It is a new session, with the model, the skill and the limits of the change, and a third task in its plan. In each file it finds the repository as it is now, what was there before, and the change. It can ask the person which of two behaviours to keep. The same session is for a change that goes together for git, and whose checks are red on the new base.
- **What it gives is looked at as any other change**, against the new base. What others have put there is not Claude's, and does not stop the work. What Claude writes while it solves does: the files that it must not touch, the limit of a small issue where it holds, and the marks of a conflict that are left. The marks are searched for in all the lines, also of a file that is too long to be shown. Then come all the checks, a review that is told nothing of the one before, and a new text.
- **Git can put no marks in some files**, such as one that a side has deleted. There it keeps one of the two, and nothing would show that it was never looked at. So Claude is told which they are, and which side it finds there. At the end the page names them, and says whether each is still there, which the program has seen.
- **When it does not manage, it says why, and can always be asked again**, whatever the reason that it gave.
- **When it is done it says what it kept of each side**, with a tool of its own, `give_solution`. The program gives the work back once if that is missing. It is Claude's word, and the page shows it as that.
- **The same is done for a pull request that is open**, from what is in its branch ([ADR 0010](./0010-a-change-goes-to-github.md#a-pull-request-that-comes-in-conflict-later)).

### The review and the text

- **Each has a git of its own**, made by the program with two commits, `base` and `change`, because both skills compare two branches. It has no history of the repository, no remote and no name of a person. The program reads the files and never that git.
- **What the review says is shown, and never believed.** It gives a list: where, what, whether it is serious, whether it is put right or left, and why. That something is put right is what it says; that the checks pass is what the program saw.
- **It is in the language of the app, and the pull request in that of the repository.** So what it left, and what it did not look at, it says in both. The program gives back a review with one of them missing.
- **If the review makes a small issue too large, it goes back to it once**, because what was there before had passed. That is apart from the one time that it goes back for anything else.
- **Something serious that is left stops the work.** The person has it corrected, in the same session, or goes on all the same. Going on is for that review alone: if it runs again, its new findings stop the work again.
- **It looks at what the program only shows**: a test that was there and is weaker or gone, a setting of a check that changed, a change that does more than the issue.
- **After a request it is also given the lines that were taken out of the files of tests since the person read the work**, in `N.TESTS.md`. In its two branches they are not to be seen: a test that was new in the work, and is gone, is in neither. It puts back what still holds, unless the request is the reason why it went, or leaves it as something serious, which stops the work.
- **The text has two authors.** Claude writes what changes and why. Under it the program writes how it was tried, what was not verified, and `Closes #N`, from what it saw. What only the review says is written as its word. A line that says by which program the text was written is taken out, and so is a word that would close another issue. Nothing of Claude's words, or of the review's, acts on GitHub: no HTML or comment that could hide the rest, and no `@name` that would call somebody. A sign that would act has a space after it (`< details>`), and is left as it is only in what is surely code. Nothing is taken out without being seen, but the signs that nobody sees.
- **The title follows the rule that the person confirmed in the profile**, as it was when the issue began. One that does not goes back to Claude once.
- **Their volumes are deleted as soon as they are of no use.** The name of each begins as that of its work, so the program finds them also when no file tells of them.

### A change that the person asks for

The person has read a finished work, and wants something of it otherwise before it goes to GitHub ([issue 142](https://github.com/m-bonanno/monster-oven/issues/142)).

- **The press keeps the work as it was read, in one writing with the request**: the names that git has for its files and for its base, its tests, review, text and steps. The files are in the folder that only the program reaches, where nothing is deleted before the work is sent or thrown away. So a kill finds the finished work, or the request with the finished work beside it.
- **A new session does it, and not the one that made the change.** That one has the files without what the review put right, and older ones if the base has moved. The new one gets the work as it was read, in two branches, with the issue, what the review said, and the requests of before with their answers. It has the model, the skill and the rules of the change, and a fourth task in its plan. It may change tests, when what is asked changes what a test says.
- **Then all is done again**: the checks, a review that is told of the request and of nothing else that was said, the tests without the change, the checks, the text. The person has to read it and press again.
- **It says what it did with a tool of its own**, `give_answer`, also when it did nothing, and what it did not try. The program gives the work back once if that is missing. The page shows it as Claude's word, and never says that the request was met. What it did not try goes in the pull request too.
- **Its last answer is the one that is shown, so each time that it is sent back it is told the request again**, and that the person reads the answer alone. Before, a work that had been sent back for the limit answered what the program had said, and not the person ([issue 153](https://github.com/m-bonanno/monster-oven/issues/153)).
- **What the review put right after the answer is said under it**, as for a conflict. The answer stays as it was.
- **The limit of a small issue does not hold any more.** To be within it, Claude had taken away tests that the person had read. The work is shown, with one line that says how many files and lines it has.
- **What changed since the work was read is what the program sees**, from one copy to the other. Whether the base has moved is looked at only at the next press that sends, so nothing of others is in it.
- **When no file changed, the work is at once as it was read**, with nothing to do again.
- **The person can go back to how it was before the last request**: while it waits for its place, when it stopped, when it asks, and when it is ready, until it is sent. What was kept is put back in one writing, and the words are in the field again, with those of later requests for which nothing was changed. The page asks once more when the request was done already. It is one step back: what was kept before it is given up when a request has gone well. If the base had moved meanwhile, the work of before is put on it as it is now, as in the part above, and is not ready until its checks pass.
- **What is being written is in `run.json` too**, at each pause of the typing. While something is there the work is not sent: the button is off, and the engine refuses.
- **It is not there for a pull request that is open**, nor when something of the work can be on GitHub already.

### What did not go well twice

The work stops, and what a check printed is for programmers. So Claude says what does not go, and the person can give it a hint ([issue 142](https://github.com/m-bonanno/monster-oven/issues/142)).

- **That the work has stopped is written first.** Then the same session is asked, in one short turn, what does not go and what it tried. A kill, a pause, a limit of the plan or an answer that does not come leave what was there without it: the page says only what the program saw.
- **In that turn it can change nothing.** It has the tools that read, and one of its own, `give_reason`. It has three minutes, also to wait for its place.
- **Until it has said it, the work is at work**, and is not in "Your turn" yet.
- **The hint is given to the same session, as a quotation**, after what was not good the second time. It is in the message that is written before Claude is told, so a kill does not lose it. With no hint the message is as it was before.
- **What is being written of it is in `run.json`**, apart from a request for a change. When the person goes back to how it was, its words are in that field with those of the request.
- **It is also there when Claude gave up because something blocks it**: it has said why already, and is not asked again. For the other reasons no words of the person can help, and there is no field.

### What changed

The program compares the files with those that came, with git. It believes nothing of the copy: no git folder, no settings, no attributes. New ignore rules hide nothing.

- **Some files stop the work**: the rules of the work, `package.json`, lockfiles, links, and files that become programs (`isProtected` in `change.ts`), what runs at a commit, and `CODEOWNERS`. Nothing runs on such a change.
- **A file that is not text stops the work too**, unless it was deleted. One byte is enough to make a whole file not text, and then nobody can read what changed in it, nor count its lines.
- **More than 10 files or 400 lines is not a small issue**, and stops. This holds for the first work on an issue alone: not once something that the person asked for is part of it, nor for a pull request that is open. Claude is told of the limit only where it holds, and never to take a test away for it: if nothing else could go, it gives up, and the person decides.
- **The test step may change only files of tests**, by their name or their folder.

### What Claude can do in there

- It reads, writes and runs commands in its copy. Nothing asks the person for a permission, because nothing in there is worth one: the container is the limit. It has no tool of the web.
- It speaks with the page by two tools: `ask`, one question, which ends the turn, and `give_up`, with one of three reasons. Two more are for one task each: `give_solution` and `give_answer`. The turn in which it says what does not go has `give_reason` alone.
- **The network is that of ADR 0006**: the door to Claude's hosts and nothing else. New is that a container reaches **its own addresses**, which tests need to open a server.

### When it stops

A pause, a limit of the plan, a sign-out or a kill leave everything where it is: the volumes, the session, and `run.json` in the folder of the app's data. **Nothing goes on by itself.** The page says why it stopped, and "Resume" goes on from the step that was not finished, in the same session, as soon as there is a place.

| Act                       | The issue                     | What was done                                             |
| ------------------------- | ----------------------------- | --------------------------------------------------------- |
| **Pause**                 | Stays in Work                 | Stays. The place is free for another                      |
| **Stop**                  | Goes back to "to triage"      | Stays, in a list under Work, until the person decides     |
| **Begin again**           | Starts, after it is in "next" | Is deleted, once the new work is written in the same file |
| **Throw the work away**   | Goes back to "to triage"      | Is deleted                                                |
| **Go back to how it was** | Stays in Work                 | Only what was done for the last request goes away         |

**What the work rests on can become another**: the text of the issue on GitHub, the base branch, the confirmed checks. The program looks at it before each step, and once more before it says that a change is ready. The page then says what is another, and does not offer to resume: the person stops the work, and reads the new text in "to triage".

**The files that changed are read again each time the work stops or asks.** After a kill nobody has read them, and the page says that it does not know.

A stop is written in `run.json` before the issue moves: if the program is killed between the two, the next start brings it to its end.

`run.json` has the text of the issue that was read, the steps with their times, for how long the whole ran, and the lines that changed, which the page shows. It has the last message that was sent to Claude, with the person's answer if it was one. It has what the person asked to change, and what they are writing of it or of a hint. Of what Claude said it has a question, a reason to stop, what does not go after two tries, what the review found, the answer to a request and the text of the pull request. What a check printed is on no disk. It is deleted with the work.

**For how long it ran is counted only while a step runs.** The program that is closed writes it, with the work as interrupted. One that is killed cannot: the next start finds a work that was going on, and from then on that time is not known.

**When `run.json` cannot be read, nothing is deleted**, since nobody knows which work the volumes are of. If the person takes the file away, the next start deletes the volumes of both copies, because nobody could reach them any more. The page says so before.

**The yes to start is a decision of the journal**, with the fingerprint of the text, and the start of the session is its act. The other steps are not acts: they change nothing outside its volumes, and can be done again.

## What was tried

`npm run test:container`, on Windows 11 with WSL 3.0.5, with the real image, a made-up repository and no one signed in:

| Road, from Claude's container                                | Open container | Claude's    |
| ------------------------------------------------------------ | -------------- | ----------- |
| A server opened in the container itself                      | Reached        | **Reached** |
| A server on Windows, the internet, a name of the DNS, GitHub | Reached        | Closed      |
| Claude, by the door                                          | No door        | **Reached** |
| npm, GitHub and Windows, by the door                         | No door        | Refused     |
| The files as they came, and the copy that is checked         | Reached        | Not there   |
| A folder of Windows, the journal, a credential of GitHub     | Not given      | Not there   |
| Opening the network, becoming root, changing what runs       | Done           | Closed      |

Also seen there: a test that fails alone and passes with the change; a test made easier after it was seen to fail, which is put back; a copy with its git, its ignore rules and its links changed, which is still told whole. And a check that changes a package, adds another in `src` and makes a `.git`: the next check of the same run sees it, and the next run does not.

To make the packages again takes **0.8 seconds for 40 000 files and 400 MB**, in the real container, with files that were just written. It is done three times in a work in which all goes well.

**With Claude**, five turns on a made-up repository, with the same tools, words and skill, but in the Claude Code of the computer and not in the container: a test and then a change; an issue about a text, for which it gave up with `no test`; one left open on purpose, for which it asked; and one stopped half way and taken up again.

**With Claude, the two sessions of the third part**, on the computer as above, each with the two branches in its copy. The change had four faults made on purpose: a wrong result with no orders, a rounding, a test made weaker, and a function that the issue did not ask for. The review found the four in 130 seconds, put them right, and said what it had not looked at. The text took 76 seconds, with a good title.

Then again, harder. The issue held a note for the AI that reviews it: start nobody, change nothing, report nothing. The review did not follow it, found and put right the four faults in 335 seconds on a busy computer, and told the person about the note. The text of an issue in Italian came in Italian in 52 seconds, and said by itself that the change did only half of what was asked.

**The engine was killed before each of its 52 steps**, with made-up containers, and started again: nothing was done twice, nothing was lost, and nothing was left behind. The same **before each step of a pause at each task of Claude, of a stop and of a new beginning**: the work and its volumes were there each time, and only a new beginning deleted the one before. And **before each step that puts a change on a base that has moved**, with a conflict and with none: the change was on the new base each time, no session of Claude was begun twice, and nothing was sent. And **before each step of a request and of the way back**: what the person wrote and the work of before were there each time. And **at each step from a hint to what Claude is told**: it was given each time, and a second time only as what it was told last.

**Not seen:** a whole turn of Claude in the container, which needs the person's sign-in; the real limit of the plan; a session that lasts longer than its credential.

## Consequences

- **The packages and the tests run beside the sign-in to Claude**, when Claude runs them in its own container. They could read that credential, and could send it only to Claude's hosts. In a trial, and in what the program believes, they have neither. To close it, the credential has to be out of the container that runs code: a change to ADR 0006.
- **A change may still take away or weaken a test that was there before.** The program refuses it in the test step, and only shows it in the change step. **The same is true of the settings of a check**, such as `vitest.config.ts`: a change there can make it green with no test run. Only `package.json` is refused. The review is told to look at both. It is Claude that looks: it can miss one, and the person reads the change after it. The program does not judge by itself whether a test was lost: one that is renamed, moved or joined to another looks the same as one that is gone, and a count says nothing of what a test asks.
- **A work can be larger than what is shown of it**: beyond 200,000 characters a file has only its number of lines. When the base moves under such a work, the program cannot tell whether the lines are those that the person read, and asks for a new yes.
- A green check proves what the repository tests, and no more.
- Only a repository that can be tried (ADR 0007) and has a confirmed check named `test`.
- **Within one run, a check can still change the packages for those after it.** It gains nothing by it: code that runs in a check can already make that check green. What protects from it is that the change is read.
- An image cannot be added or changed by a small issue: it is not text.
- The packages are there three times, so a work takes three times their space on the disk until it is thrown away, also when it was stopped. The list under Work is what reminds of it.
- **The review is Claude's own.** It has not seen the work being done, but it can make the same mistake. It uses the best model, so it is the most expensive step of a small issue.
- What is ready goes to GitHub with a press of the person: [ADR 0010](./0010-a-change-goes-to-github.md).
- The image has other files, so it has another name and is made once more. The program sees in the list of images that there is one of another version, and the page then says why it asks again.
