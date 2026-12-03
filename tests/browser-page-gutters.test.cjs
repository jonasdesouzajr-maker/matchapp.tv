'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const shell = fs.readFileSync(require.resolve('../patches/jonas-adult-page.js'), 'utf8');

for (const mode of [
    {name:'Android Chrome', ua:'Mozilla/5.0 Android Chrome/156 Mobile Safari/537.36', browser:true},
    {name:'Safari', ua:'Mozilla/5.0 Macintosh Safari/605.1.15', browser:true},
    {name:'generic Android in-app browser', ua:'Mozilla/5.0 (Linux; Android 16; wv) Chrome/156 Mobile Safari/537.36', browser:true},
    {name:'Instagram in-app browser', ua:'Mozilla/5.0 (Linux; Android 16; wv) Chrome/156 Mobile Safari/537.36 Instagram 400.0.0.0 Android', browser:true},
    {name:'Facebook in-app browser', ua:'Mozilla/5.0 (Linux; Android 16; wv) Chrome/156 Mobile Safari/537.36 [FBAN/FB4A;FBAV/500.0.0.0;]', browser:true},
    {name:'native adult UA', ua:'Chrome/156 MatchAppTVAndroid/1.1.65 MatchAppAiAndroid/1.1.65', browser:false},
    {name:'native Kids UA', ua:'Chrome/156 MatchAppAiKidsAndroid/1.1.26', browser:false},
    {name:'native UA without version', ua:'Chrome/156 MatchAppAiAndroid', browser:false},
    {name:'native effects bridge', fx:true, browser:false},
    {name:'native auth bridge', auth:true, browser:false},
    {name:'native presentation class', nativeClass:'matchapp-android', browser:false},
    {name:'native Ai presentation class', nativeClass:'matchapp-ai-android', browser:false},
    {name:'embedded document', embedded:true, browser:false}
]) test('browser presentation correctly classifies '+mode.name, () => {
    const dom = new JSDOM('<html><head></head><body><iframe></iframe></body></html>', {
        url: 'https://matchapp.tv/news/', runScripts: 'outside-only'
    });
    try {
        const target = mode.embedded ? dom.window.frames[0] : dom.window;
        Object.defineProperty(target.navigator, 'userAgent', {value:mode.ua || 'Chrome/156'});
        if(mode.fx)target.MatchAppFx={};
        if(mode.auth)target.MatchAppNativeAuth={};
        if(mode.nativeClass)target.document.documentElement.classList.add(mode.nativeClass);
        target.eval(shell);
        assert.equal(target.document.documentElement.classList.contains('ma-browser-gutters'),mode.browser);
        assert.equal(target.document.documentElement.classList.contains('ma-plain-browser'),mode.browser);
        assert.equal(!!target.document.getElementById('ma-browser-presentation'),mode.browser);
    } finally { dom.window.close(); }
});

test('generic in-app browsers still preserve the existing isolated-route exclusions', () => {
    for(const route of ['/kids/','/oauth/','/private-voice/','/android-studio/','/lumina-match/','/lumina-pair/','/lumina-par/']){
        const dom=new JSDOM('<html><head></head><body></body></html>',{url:'https://matchapp.tv'+route,runScripts:'outside-only'});
        try{
            Object.defineProperty(dom.window.navigator,'userAgent',{value:'Mozilla/5.0 (Linux; Android 16; wv) Chrome/156 Instagram'});
            dom.window.eval(shell);
            assert.equal(dom.window.document.documentElement.classList.contains('ma-plain-browser'),false,route);
            assert.equal(dom.window.document.getElementById('ma-browser-presentation'),null,route);
        }finally{dom.window.close();}
    }
});
