const $list = $("#ft_list");

function save() {
    const todos = $list.children().map(function () {
        return $(this).text();
    }).get();
    const value = encodeURIComponent(JSON.stringify(todos));
    document.cookie = "todos=" + value + "; max-age=31536000; path=/";
}

function load() {
    const found = document.cookie.split("; ").find(function (c) {
        return c.startsWith("todos=");
    });
    if (!found) return;
    const todos = JSON.parse(decodeURIComponent(found.slice("todos=".length)));
    $.each(todos, function (index, text) {
        $list.append(createTodo(text));
    });
}

function createTodo(text) {
    return $("<div>").text(text).on("click", function () {
        if (confirm("Do you want to remove this TO DO?")) {
            $(this).remove();
            save();
        }
    });
}

$("#new").on("click", function () {
    const text = prompt("New TO DO:");
    if (text === null || text.trim() === "") return;
    $list.prepend(createTodo(text.trim()));
    save();
});

load();