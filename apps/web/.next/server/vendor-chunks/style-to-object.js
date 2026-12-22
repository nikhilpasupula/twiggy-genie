"use strict";
/*
 * ATTENTION: An "eval-source-map" devtool has been used.
 * This devtool is neither made for production nor for readable output files.
 * It uses "eval()" calls to create a separate source file with attached SourceMaps in the browser devtools.
 * If you are trying to read the output file, select a different devtool (https://webpack.js.org/configuration/devtool/)
 * or disable the default devtool with "devtool: false".
 * If you are looking for production-ready output files, see mode: "production" (https://webpack.js.org/configuration/mode/).
 */
exports.id = "vendor-chunks/style-to-object";
exports.ids = ["vendor-chunks/style-to-object"];
exports.modules = {

/***/ "(ssr)/../../node_modules/style-to-object/esm/index.mjs":
/*!********************************************************!*\
  !*** ../../node_modules/style-to-object/esm/index.mjs ***!
  \********************************************************/
/***/ ((__unused_webpack___webpack_module__, __webpack_exports__, __webpack_require__) => {

eval("__webpack_require__.r(__webpack_exports__);\n/* harmony export */ __webpack_require__.d(__webpack_exports__, {\n/* harmony export */   \"default\": () => (/* binding */ StyleToObject)\n/* harmony export */ });\n/* harmony import */ var inline_style_parser__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! inline-style-parser */ \"(ssr)/../../node_modules/inline-style-parser/esm/index.mjs\");\n\n//#region src/index.ts\n/**\n* Parses inline style to object.\n*\n* @param style - Inline style.\n* @param iterator - Iterator.\n* @returns - Style object or null.\n*\n* @example Parsing inline style to object:\n*\n* ```js\n* import parse from 'style-to-object';\n* parse('line-height: 42;'); // { 'line-height': '42' }\n* ```\n*/\nfunction StyleToObject(style, iterator) {\n\tlet styleObject = null;\n\tif (!style || typeof style !== \"string\") return styleObject;\n\tconst declarations = (0,inline_style_parser__WEBPACK_IMPORTED_MODULE_0__[\"default\"])(style);\n\tconst hasIterator = typeof iterator === \"function\";\n\tdeclarations.forEach((declaration) => {\n\t\tif (declaration.type !== \"declaration\") return;\n\t\tconst { property, value } = declaration;\n\t\tif (hasIterator) iterator(property, value, declaration);\n\t\telse if (value) {\n\t\t\tstyleObject = styleObject ?? {};\n\t\t\tstyleObject[property] = value;\n\t\t}\n\t});\n\treturn styleObject;\n}\n//#endregion\n\n\n//# sourceMappingURL=index.mjs.map//# sourceURL=[module]\n//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiKHNzcikvLi4vLi4vbm9kZV9tb2R1bGVzL3N0eWxlLXRvLW9iamVjdC9lc20vaW5kZXgubWpzIiwibWFwcGluZ3MiOiI7Ozs7O0FBQXdDO0FBQ3hDO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLHlCQUF5QixJQUFJLEtBQUs7QUFDbEM7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLHNCQUFzQiwrREFBSztBQUMzQjtBQUNBO0FBQ0E7QUFDQSxVQUFVLGtCQUFrQjtBQUM1QjtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsRUFBRTtBQUNGO0FBQ0E7QUFDQTtBQUNvQzs7QUFFcEMiLCJzb3VyY2VzIjpbIkM6XFxVc2Vyc1xccGFzdXBcXC5nZW1pbmlcXGFudGlncmF2aXR5XFxzY3JhdGNoXFx0d2lnZ3ktZ2VuaWVcXG5vZGVfbW9kdWxlc1xcc3R5bGUtdG8tb2JqZWN0XFxlc21cXGluZGV4Lm1qcyJdLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgcGFyc2UgZnJvbSBcImlubGluZS1zdHlsZS1wYXJzZXJcIjtcbi8vI3JlZ2lvbiBzcmMvaW5kZXgudHNcbi8qKlxuKiBQYXJzZXMgaW5saW5lIHN0eWxlIHRvIG9iamVjdC5cbipcbiogQHBhcmFtIHN0eWxlIC0gSW5saW5lIHN0eWxlLlxuKiBAcGFyYW0gaXRlcmF0b3IgLSBJdGVyYXRvci5cbiogQHJldHVybnMgLSBTdHlsZSBvYmplY3Qgb3IgbnVsbC5cbipcbiogQGV4YW1wbGUgUGFyc2luZyBpbmxpbmUgc3R5bGUgdG8gb2JqZWN0OlxuKlxuKiBgYGBqc1xuKiBpbXBvcnQgcGFyc2UgZnJvbSAnc3R5bGUtdG8tb2JqZWN0JztcbiogcGFyc2UoJ2xpbmUtaGVpZ2h0OiA0MjsnKTsgLy8geyAnbGluZS1oZWlnaHQnOiAnNDInIH1cbiogYGBgXG4qL1xuZnVuY3Rpb24gU3R5bGVUb09iamVjdChzdHlsZSwgaXRlcmF0b3IpIHtcblx0bGV0IHN0eWxlT2JqZWN0ID0gbnVsbDtcblx0aWYgKCFzdHlsZSB8fCB0eXBlb2Ygc3R5bGUgIT09IFwic3RyaW5nXCIpIHJldHVybiBzdHlsZU9iamVjdDtcblx0Y29uc3QgZGVjbGFyYXRpb25zID0gcGFyc2Uoc3R5bGUpO1xuXHRjb25zdCBoYXNJdGVyYXRvciA9IHR5cGVvZiBpdGVyYXRvciA9PT0gXCJmdW5jdGlvblwiO1xuXHRkZWNsYXJhdGlvbnMuZm9yRWFjaCgoZGVjbGFyYXRpb24pID0+IHtcblx0XHRpZiAoZGVjbGFyYXRpb24udHlwZSAhPT0gXCJkZWNsYXJhdGlvblwiKSByZXR1cm47XG5cdFx0Y29uc3QgeyBwcm9wZXJ0eSwgdmFsdWUgfSA9IGRlY2xhcmF0aW9uO1xuXHRcdGlmIChoYXNJdGVyYXRvcikgaXRlcmF0b3IocHJvcGVydHksIHZhbHVlLCBkZWNsYXJhdGlvbik7XG5cdFx0ZWxzZSBpZiAodmFsdWUpIHtcblx0XHRcdHN0eWxlT2JqZWN0ID0gc3R5bGVPYmplY3QgPz8ge307XG5cdFx0XHRzdHlsZU9iamVjdFtwcm9wZXJ0eV0gPSB2YWx1ZTtcblx0XHR9XG5cdH0pO1xuXHRyZXR1cm4gc3R5bGVPYmplY3Q7XG59XG4vLyNlbmRyZWdpb25cbmV4cG9ydCB7IFN0eWxlVG9PYmplY3QgYXMgZGVmYXVsdCB9O1xuXG4vLyMgc291cmNlTWFwcGluZ1VSTD1pbmRleC5tanMubWFwIl0sIm5hbWVzIjpbXSwiaWdub3JlTGlzdCI6WzBdLCJzb3VyY2VSb290IjoiIn0=\n//# sourceURL=webpack-internal:///(ssr)/../../node_modules/style-to-object/esm/index.mjs\n");

/***/ })

};
;