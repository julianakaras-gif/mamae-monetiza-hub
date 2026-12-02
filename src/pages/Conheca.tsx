import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Heart } from "lucide-react";

const passos = [
  {
    titulo: "Diagnóstico",
    texto: "a Sofia faz 6 perguntas rápidas e indica o caminho que mais combina com você hoje.",
  },
  {
    titulo: "Sua trilha",
    texto:
      "cada caminho tem uma sequência de assistentes especialistas. Você conversa com um de cada vez, no seu ritmo.",
  },
  {
    titulo: "Tudo conectado",
    texto: "o que você conta para um assistente, os próximos já sabem. Você não precisa repetir sua história.",
  },
  {
    titulo: "Seus projetos",
    texto: "organize mais de um negócio no app e acompanhe o progresso de cada um.",
  },
];

const caminhos = [
  {
    titulo: "Produto próprio",
    texto: "e-book, curso, mentoria ou outro produto feito a partir do que você sabe.",
  },
  { titulo: "Afiliação", texto: "vender produtos de outras pessoas e ganhar comissão." },
  { titulo: "UGC para marcas", texto: "criar vídeos caseiros de produtos que as marcas compram." },
  { titulo: "Canal dark", texto: "montar um canal sem precisar aparecer." },
];

const Flor = () => (
  <svg viewBox="0 0 120 120" className="w-16 h-16 sm:w-20 sm:h-20 mx-auto" aria-hidden="true">
    {[0, 45, 90, 135, 180, 225, 270, 315].map((r) => (
      <ellipse key={r} cx="60" cy="41" rx="15" ry="42" transform={`rotate(${r} 60 60)`} fill="hsl(var(--accent))" />
    ))}
    <circle cx="60" cy="60" r="15" fill="hsl(var(--gold))" />
    <circle cx="60" cy="60" r="7" fill="hsl(var(--background))" />
  </svg>
);

const Conheca = () => {
  return (
    <div className="min-h-screen bg-background animate-fade-in">
      <Helmet>
        <title>Conheça o app | Talento</title>
        <meta
          name="description"
          content="Todo mundo tem um talento. Este app te ajuda a descobrir o seu e transformar em um negócio."
        />
        <link rel="canonical" href="https://mamae-monetiza-hub.lovable.app/conheca" />
        <meta property="og:title" content="Conheça o app | Talento" />
        <meta
          property="og:description"
          content="Todo mundo tem um talento. Este app te ajuda a descobrir o seu e transformar em um negócio."
        />
        <meta property="og:url" content="https://mamae-monetiza-hub.lovable.app/conheca" />
      </Helmet>

      {/* Abertura */}
      <header className="relative overflow-hidden" style={{ background: "var(--gradient-auth)" }}>
        <div
          className="absolute -top-24 -left-24 w-72 h-72 rounded-full"
          style={{ backgroundColor: "hsl(var(--gold))", opacity: 0.07 }}
        />
        <div
          className="absolute -bottom-32 -right-16 w-96 h-96 rounded-full"
          style={{ backgroundColor: "hsl(var(--accent))", opacity: 0.08 }}
        />
        <div className="relative z-10 max-w-2xl mx-auto px-6 py-16 sm:py-24 text-center">
          <Flor />
          <h1 className="font-display text-primary-foreground text-6xl sm:text-7xl leading-none mt-6 mb-5">
            Talento
          </h1>
          <p className="font-display text-secondary text-2xl sm:text-[28px] leading-snug mb-6">
            Todo mundo tem um talento. Este app te ajuda a descobrir o seu e transformar em um negócio.
          </p>
          <p
            className="text-[15px] sm:text-base leading-relaxed max-w-xl mx-auto"
            style={{ color: "hsl(var(--primary-foreground) / 0.8)" }}
          >
            O Talento é um app com assistentes de inteligência artificial que guiam mulheres, passo a passo, a criar
            o próprio negócio digital e chegar à primeira venda.
          </p>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-5 sm:px-6 py-12 sm:py-16 space-y-14 sm:space-y-16">
        {/* Como funciona */}
        <section aria-labelledby="como-funciona">
          <h2 id="como-funciona" className="font-display text-foreground text-3xl sm:text-4xl mb-6 text-center">
            Como funciona
          </h2>
          <ol className="space-y-4">
            {passos.map((p, i) => (
              <li key={p.titulo} className="flex gap-4 bg-card rounded-2xl shadow-card p-5 sm:p-6">
                <span
                  className="flex-shrink-0 w-10 h-10 rounded-full bg-primary text-primary-foreground font-display text-xl flex items-center justify-center"
                  aria-hidden="true"
                >
                  {i + 1}
                </span>
                <p className="text-[15px] leading-relaxed text-foreground pt-1.5">
                  <strong className="font-semibold text-primary">{p.titulo}:</strong> {p.texto}
                </p>
              </li>
            ))}
          </ol>
        </section>

        {/* Caminhos disponíveis */}
        <section aria-labelledby="caminhos">
          <h2 id="caminhos" className="font-display text-foreground text-3xl sm:text-4xl mb-6 text-center">
            Caminhos disponíveis
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {caminhos.map((c) => (
              <article
                key={c.titulo}
                className="bg-card rounded-2xl border border-border p-5 sm:p-6"
                style={{ borderTop: "3px solid hsl(var(--accent))" }}
              >
                <h3 className="font-display text-primary text-2xl mb-2">{c.titulo}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{c.texto}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Apoio no caminho */}
        <section aria-labelledby="apoio" className="bg-secondary rounded-3xl p-6 sm:p-8 text-center">
          <div className="w-12 h-12 rounded-full bg-card flex items-center justify-center mx-auto mb-4">
            <Heart size={22} className="text-primary" />
          </div>
          <h2 id="apoio" className="font-display text-foreground text-3xl mb-3">
            Apoio no caminho
          </h2>
          <p className="text-[15px] leading-relaxed text-secondary-foreground max-w-xl mx-auto">
            A Serena fica sempre à mão para te ajudar com o lado emocional: insegurança, cansaço, medo de começar.
          </p>
        </section>

        {/* Nota */}
        <p
          className="text-[13px] leading-relaxed text-muted-foreground text-center max-w-xl mx-auto pl-4 pr-4 py-3 rounded-xl"
          style={{ border: "1px dashed hsl(var(--gold) / 0.6)" }}
        >
          O Talento não promete faturamento nem prazo. Ele te ajuda a dar o próximo passo com clareza.
        </p>

        {/* Botões */}
        <div className="flex flex-col sm:flex-row gap-3 justify-center pb-4">
          <Link
            to="/login"
            className="w-full sm:w-auto px-8 py-3.5 rounded-pill border border-primary text-primary font-semibold text-[15px] text-center hover:bg-primary/5 transition-colors"
          >
            Já tenho acesso
          </Link>
          <a
            href="https://instagram.com/julianakaras.ia"
            target="_blank"
            rel="noopener noreferrer"
            className="w-full sm:w-auto px-8 py-3.5 rounded-pill bg-primary text-primary-foreground font-semibold text-[15px] text-center hover:opacity-90 transition-opacity"
          >
            Quero meu acesso
          </a>
        </div>
      </main>
    </div>
  );
};

export default Conheca;
