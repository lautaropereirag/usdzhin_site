// Titulo de seccion: el mismo Anton de la portada, y al costado un dato chico
// (unidad, hora de actualizacion) o un control, como las monedas, cuando hace falta.
const SectionTitle = ({ id, children, aside }) => (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <h2 id={id} className="font-display text-3xl leading-none text-slate-900 dark:text-white sm:text-4xl">
            {children}
        </h2>
        {typeof aside === "string" ? (
            <span className="text-xs text-slate-500 dark:text-slate-400">{aside}</span>
        ) : aside}
    </div>
);

export default SectionTitle;
