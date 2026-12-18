#!/usr/bin/env bash
# Stop hook: warns Rich if work is not committed or not pushed. Never blocks.
set -u
cd "${CLAUDE_PROJECT_DIR:-.}" 2>/dev/null || exit 0
git rev-parse --is-inside-work-tree >/dev/null 2>&1 || exit 0

msg=""
dirty=$(git status --porcelain 2>/dev/null | wc -l | tr -d ' ')
[ "$dirty" != "0" ] && msg="$dirty file modificati non committati"

branch=$(git branch --show-current 2>/dev/null)
if [ -n "$branch" ]; then
  # Works also in shallow single-branch clones (no remote-tracking refs): ask the remote directly.
  remote_sha=$(timeout 10 git ls-remote origin "refs/heads/$branch" 2>/dev/null | cut -f1)
  head_sha=$(git rev-parse HEAD 2>/dev/null)
  main_sha=$(timeout 10 git ls-remote origin refs/heads/main 2>/dev/null | cut -f1)
  if [ -z "$remote_sha" ]; then
    # New session branch with no own commits (HEAD = main) is not pending work.
    [ "$branch" != "main" ] && [ "$head_sha" != "$main_sha" ] && msg="${msg:+$msg; }branch $branch mai pushato"
  elif [ "$remote_sha" != "$head_sha" ]; then
    if git merge-base --is-ancestor "$remote_sha" HEAD 2>/dev/null || ! git cat-file -e "$remote_sha" 2>/dev/null; then
      msg="${msg:+$msg; }commit non pushati su $branch"
    fi
  fi
fi

[ -z "$msg" ] && exit 0
printf '{"systemMessage": "⚠️ Da sistemare: %s. Chiedi a Claude di committare e pushare, o lancia /pending per le PR."}\n' "$msg"
exit 0
