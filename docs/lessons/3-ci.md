# Lesson 3: CI

Until now, whether the tests ran depended on you. From now on GitHub runs them after every push, on a new computer that knows
nothing of your PC. That is **continuous integration**: every change is checked at once, so when something breaks you know
which change did it.

## Workflow, job, step

[.github/workflows/ci.yml](../../.github/workflows/ci.yml) is a **workflow**. `on` says when it starts: at a push, and for a
pull request. It has three **jobs**, which run at the same time, each on a computer of its own that is deleted afterwards:

| Job | What it does |
|---|---|
| API | `./mvnw verify`, with a real PostgreSQL |
| Website | Lint, types, tests, and whether the generated types still match the contract |
| Whole app in a browser | Builds the images, starts everything with Compose, and signs in and clicks like a person |

A job is a list of **steps**. A step runs a command (`run`) or an **action**, a ready-made step from somebody else (`uses`). A
command that ends with an error stops its job and turns the run red.

They are the commands of the README. A pipeline that does something else than you do on your PC finds errors that you cannot
repeat.

## Caching

A new computer has no libraries. `cache: maven` and `cache: npm` keep the downloaded ones for the next run. The name of the
cache contains a fingerprint of `pom.xml` or `package-lock.json`, so a changed list of libraries makes a new cache.

A cache only saves time: without it, the result has to be the same.

## Somebody else's code

An action can do what the job can do. Hence:

- **`permissions: contents: read`**: the job can read the repository, not change it.
- **A commit instead of a version**: `actions/checkout@3d3c42e…`. A version is a tag, and whoever takes over the action can
  move the tag to other code. Dependabot proposes the new commits once a month.
- **No secrets.** The app needs passwords to start, so the job makes them up, and they disappear with the computer.

## Required checks

A red run does not stop anybody by itself: the commit is already on `main`. To refuse it beforehand, one works on a branch,
opens a pull request, and tells GitHub in *Settings → Rules* that `main` only accepts pull requests whose three jobs are green.
In a team that is the usual way. This project has one author who pushes to `main`, so the rule is not switched on.

## Exercise

1. Open the *Actions* tab on GitHub and look at the last run. Which job takes longest, and which of its steps?
2. Make a branch (`git switch -c try-red`), change a word that a test looks for in `web/messages/en.json`, and push it.
   **Before pushing, write down** which jobs you expect to turn red.
3. Read the error on GitHub only, without running anything on your PC. Does it say enough to repair it?
4. Repair it and push again. Then delete the branch, here and on GitHub.

<details>
<summary>Answers</summary>

1. Usually the browser job: it builds both images and starts five containers before the first test.
2. It depends on the word. Browser tests that read their texts from the same file follow the change and stay green, tests
   with the word written out turn red. A test that never fails protects against nothing, so it is worth seeing one fail.
3. It should. If not, improve the test's name or message: you will read it on a day when you are in a hurry.
4. `git push origin --delete try-red` and `git branch -D try-red`.

</details>
