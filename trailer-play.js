/* Click-to-play trailers. */
document.querySelectorAll('.sg-play').forEach(function(b){b.addEventListener('click',function(){
var f=document.createElement('iframe');f.src='https://www.youtube.com/embed/'+b.dataset.yt+'?autoplay=1&cc_load_policy=1&cc_lang_pref=en';f.dataset.hubAutoplayChecked='true';f.title=b.dataset.title;
f.allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';f.referrerPolicy='strict-origin-when-cross-origin';f.allowFullscreen=true;f.tabIndex=0;
b.replaceWith(f);f.focus();});});
