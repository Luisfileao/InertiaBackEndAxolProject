<?php

// O iframe isolado do Unity tem origem opaca. Somente estes dois binários são públicos.
$path = rawurldecode(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?? '');
$tipos = [
    '/viewer-3d/Build/Transformador WEBGL.data' => 'application/octet-stream',
    '/viewer-3d/Build/Transformador WEBGL.wasm' => 'application/wasm',
];

if (isset($tipos[$path]) && is_file(getcwd().$path)) {
    header('Access-Control-Allow-Origin: *');
    header('Content-Type: '.$tipos[$path]);
    header('Content-Length: '.filesize(getcwd().$path));
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        readfile(getcwd().$path);
    }
    return true;
}

return require __DIR__.'/vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php';
