// DachaLux yordamchi — umumiy qism. Har bir sayt bo'limi (olx.js, joymee.js, facebook.js) shu yerga ro'yxatdan o'tadi.
(() => {
  if (window.DLX) return;
  window.DLX = {
    API: "https://xmuatfimdtuhpaitnwnt.supabase.co/functions/v1/dachalux-bot?api=list",
    sites: [],
    register(site) { this.sites.push(site); },
  };
})();
