/**
 * Fills each code block of the wiki with a piece of the game's source, read
 * from the files themselves so that the page does not go out of date.
 */
const SOURCE_URL = "https://github.com/Girgetto/gravity/blob/master/";
const sources = {};

function loadSource(path) {
  if (!sources[path]) {
    sources[path] = fetch(path).then((response) => {
      if (!response.ok) throw new Error(response.status);
      return response.text();
    });
  }
  return sources[path];
}

// The block that starts on the line beginning with `from` ends where its
// brackets close at the same indentation. With `until` it stops before the line
// holding it, leaving out a block that was only just opened.
function extract(source, from, until) {
  const lines = source.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim().startsWith(from));
  if (start < 0) return null;

  const indent = lines[start].match(/^\s*/)[0];
  let end = start;
  if (until) {
    while (end + 1 < lines.length && !lines[end + 1].includes(until)) end++;
    while (end > start && lines[end].endsWith("{")) end--;
  } else if (!lines[start].endsWith(";")) {
    const closing = new RegExp(`^${indent}[\\]}]`);
    while (end + 1 < lines.length && !closing.test(lines[end])) end++;
  }

  const code = lines
    .slice(start, end + 1)
    .map((line) => line.slice(indent.length))
    .join("\n");
  return { code: until ? `${code}\n// ...` : code, first: start + 1, last: end + 1 };
}

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function showCode(block) {
  const { src, from, until } = block.dataset;
  const link = element("a", src);
  link.href = SOURCE_URL + src;
  block.appendChild(link);

  return loadSource(src)
    .then((source) => {
      const found = extract(source, from, until);
      if (!found) return;
      link.textContent = `${src}, lines ${found.first} to ${found.last}`;
      link.href += `#L${found.first}-L${found.last}`;
      const pre = document.createElement("pre");
      pre.tabIndex = 0;
      pre.appendChild(element("code", found.code));
      block.appendChild(pre);
    })
    .catch(() => {
      // Without the file, the link to GitHub is still there
    });
}

Promise.all(Array.from(document.querySelectorAll(".code"), showCode)).then(() => {
  // The page grew while loading, so go back to the section that was asked for
  const target = document.getElementById(location.hash.slice(1));
  if (target) target.scrollIntoView();
});
