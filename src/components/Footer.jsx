// Texto y links sueltos sobre una raya: el mismo tono que el resto del sitio.
const Footer = () => {
  const link = "text-sm text-slate-600 underline decoration-[color:var(--border-color)] underline-offset-4 transition-colors hover:decoration-current dark:text-slate-400";
  return (
    <footer className="mt-auto w-full">
      <div className="container mx-auto px-4 sm:px-6 lg:px-20">
        <div className="flex flex-col gap-8 border-t border-[color:var(--border-color)] py-10 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <p className="font-display text-2xl leading-none text-slate-900 dark:text-white">USDzhin</p>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Datos de DolarApi, ComparaDolar y ComparaPix, actualizados cada minuto.
            </p>
          </div>

          <div className="space-y-2 sm:text-right">
            <p className="flex gap-5 sm:justify-end">
              <a href="https://www.linkedin.com/in/lautaro-pereira-garobi-394810229/" target="_blank" rel="noopener noreferrer" className={link}>
                LinkedIn
              </a>
              <a href="https://github.com/lautaropereirag" target="_blank" rel="noopener noreferrer" className={link}>
                GitHub
              </a>
              <a href="https://mail.google.com/mail/?view=cm&to=lautaropereirag@gmail.com" target="_blank" rel="noopener noreferrer" className={link}>
                Email
              </a>
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              © {new Date().getFullYear()} USDzhin · Hecho en Argentina
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
