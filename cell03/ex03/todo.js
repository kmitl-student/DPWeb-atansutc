const list = document.getElementById("ft_list");

function save() {
    const todos = Array.from(list.children, function (item) {
        return item.textContent;
    });
    const value = encodeURIComponent(JSON.stringify(todos));
    document.cookie = "todos=" + value + "; max-age=31536000; path=/";
}

function load() {
    const found = document.cookie.split("; ").find(function (c) {
        return c.startsWith("todos=");
    });
    if (!found) return;
    const todos = JSON.parse(decodeURIComponent(found.slice("todos=".length)));
    todos.forEach(function (text) {
        list.appendChild(createTodo(text));
    });
}

function createTodo(text) {
    const item = document.createElement("div");
    item.textContent = text;
    item.addEventListener("click", function () {
        if (confirm("Do you want to remove this TO DO?")) {
            item.remove();
            save();
        }
    });
    return item;
}

document.getElementById("new").addEventListener("click", function () {
    const text = prompt("New TO DO:");
    if (text === null || text.trim() === "") return;
    list.prepend(createTodo(text.trim()));
    save();
});

load();