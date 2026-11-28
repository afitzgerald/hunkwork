use hunkwork::{parse_git_diff, FileChange};

const MULTI_FILE: &str = include_str!("fixtures/multi-file.diff");

fn summary(file: &FileChange) -> (&str, Option<&str>, String, usize, usize, &str) {
    (
        &file.path,
        file.previous_path.as_deref(),
        format!("{:?}", file.status).to_lowercase(),
        file.additions,
        file.deletions,
        match file.patch.as_deref() {
            None => "binary",
            Some("") => "empty",
            Some(_) => "patch",
        },
    )
}

#[test]
fn matches_the_swift_diffkit_multi_file_fixture() {
    let files = parse_git_diff(MULTI_FILE);
    let expected = [
        ("added.go", None, "added", 2, 0, "patch"),
        ("blob.bin", None, "added", 0, 0, "binary"),
        ("dir/moved.txt", Some("moved.txt"), "renamed", 0, 0, "empty"),
        ("doomed.rb", None, "removed", 0, 2, "patch"),
        ("empty.txt", None, "added", 0, 0, "empty"),
        ("main.swift", None, "modified", 3, 2, "patch"),
        ("my file.txt", None, "modified", 1, 0, "patch"),
        ("naïve.txt", None, "modified", 1, 1, "patch"),
        (
            "new name.txt",
            Some("old name.txt"),
            "renamed",
            1,
            1,
            "patch",
        ),
        ("nonl.txt", None, "modified", 2, 1, "patch"),
        ("run.sh", None, "modified", 0, 0, "empty"),
        ("copy.swift", Some("main.swift"), "copied", 1, 0, "patch"),
    ];
    assert_eq!(
        files.iter().map(summary).collect::<Vec<_>>(),
        expected.map(|(path, previous, status, added, removed, state)| (
            path,
            previous,
            status.to_owned(),
            added,
            removed,
            state,
        ))
    );
    assert!(files[1].binary);
    assert!(files[5]
        .patch
        .as_deref()
        .unwrap()
        .starts_with("@@ -1,4 +1,4 @@\n"));
    assert!(files[9]
        .patch
        .as_deref()
        .unwrap()
        .contains("\\ No newline at end of file"));
    assert!(files[11].patch.as_deref().unwrap().ends_with("+extra"));
    assert_eq!(
        parse_git_diff(&format!("commit abc\nAuthor: x\n\n    msg\n\n{MULTI_FILE}")),
        files
    );
    assert!(parse_git_diff("").is_empty());
    assert!(parse_git_diff("not a diff\n").is_empty());

    let crlf = parse_git_diff(&MULTI_FILE.replace('\n', "\r\n"));
    assert_eq!(
        crlf.iter().map(summary).collect::<Vec<_>>(),
        files.iter().map(summary).collect::<Vec<_>>()
    );
    assert!(crlf[5].patch.as_deref().unwrap().contains("+ONE\r\n"));
}

#[test]
fn handles_color_prefix_options_and_paths_without_hunks() {
    let plain = "diff --git a/f.txt b/f.txt\n--- a/f.txt\n+++ b/f.txt\n@@ -1 +1 @@\n-old\n+new\n";
    let expected = parse_git_diff(plain);
    let colored = plain
        .lines()
        .map(|line| format!("\x1b[1m{line}\x1b[m\n"))
        .collect::<String>();
    assert_eq!(parse_git_diff(&colored), expected);
    assert_eq!(
        parse_git_diff(
            &plain
                .replace("a/f.txt", "i/f.txt")
                .replace("b/f.txt", "w/f.txt")
        ),
        expected
    );
    assert_eq!(
        parse_git_diff(
            &plain
                .replace("a/f.txt", "f.txt")
                .replace("b/f.txt", "f.txt")
        ),
        expected
    );
    let cases = [
        (
            "diff --git a/x b/y.sh b/x b/y.sh\nold mode 100644\nnew mode 100755\n",
            "x b/y.sh",
        ),
        ("diff --git a/plain \"b/tab\\there\"\n", "tab\there"),
        ("diff --git \"a/quo\\\"ted\" \"b/quo\\\"ted\"\n", "quo\"ted"),
        (
            "diff --git a/x a/x\nold mode 100644\nnew mode 100755\n",
            "a/x",
        ),
    ];
    for (input, path) in cases {
        assert_eq!(parse_git_diff(input)[0].path, path);
    }
    let escaped = parse_git_diff(&plain.replace("+new", "+\x1b[31mnew"));
    assert!(escaped[0]
        .patch
        .as_deref()
        .unwrap()
        .ends_with("+\x1b[31mnew"));
    let deleted = parse_git_diff("diff --git a/logo.png b/logo.png\ndeleted file mode 100644\nGIT binary patch\nliteral 0\nHcmV?d00001\n");
    assert_eq!(
        summary(&deleted[0]),
        ("logo.png", None, "removed".into(), 0, 0, "binary")
    );
}

#[test]
fn projects_conflicts_and_resolved_merges_onto_the_first_parent() {
    let conflict = "diff --cc f.txt\n--- a/f.txt\n+++ b/f.txt\n@@@ -1,3 -1,3 +1,7 @@@\n  a\n++<<<<<<< HEAD\n +MAIN\n++=======\n+ SIDE\n++>>>>>>> side\n  c\n";
    let files = parse_git_diff(conflict);
    assert_eq!(
        summary(&files[0]),
        ("f.txt", None, "modified".into(), 4, 0, "patch")
    );
    assert_eq!(
        files[0].patch.as_deref(),
        Some("@@ -1,3 +1,7 @@\n a\n+<<<<<<< HEAD\n MAIN\n+=======\n+SIDE\n+>>>>>>> side\n c")
    );
    let merge = "diff --combined f.txt\n--- a/f.txt\n+++ b/f.txt\n@@@ -1,3 -1,3 +1,3 @@@ block\n  a\n- MAIN\n -SIDE\n++BOTH\n  c\n";
    let files = parse_git_diff(merge);
    assert_eq!(
        files[0].patch.as_deref(),
        Some("@@ -1,3 +1,3 @@ block\n a\n-MAIN\n+BOTH\n c")
    );
}

#[test]
fn merges_delete_add_pairs_for_type_changes() {
    let files = parse_git_diff("diff --git a/g.txt b/g.txt\ndeleted file mode 100644\n--- a/g.txt\n+++ /dev/null\n@@ -1,3 +0,0 @@\n-main-g\n-keep\n-side-g\ndiff --git a/g.txt b/g.txt\nnew file mode 120000\n--- /dev/null\n+++ b/g.txt\n@@ -0,0 +1 @@\n+f.txt\n\\ No newline at end of file\n");
    assert_eq!(files.len(), 1);
    assert_eq!(
        summary(&files[0]),
        ("g.txt", None, "changed".into(), 1, 3, "patch")
    );
    assert_eq!(files[0].patch.as_deref(), Some("@@ -1,3 +0,0 @@\n-main-g\n-keep\n-side-g\n@@ -0,0 +1 @@\n+f.txt\n\\ No newline at end of file"));
}
