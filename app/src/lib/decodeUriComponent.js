// O query-string 7 (do expo-router) chama o decode-uri-component com require(), e a 0.5 só é ESM: viria o módulo, não a função.
// O metro.config.js e o jest apontam o nome para cá. Sai com o SDK 58, que não usa o query-string.
module.exports = require('../../node_modules/decode-uri-component/index.js').default;
