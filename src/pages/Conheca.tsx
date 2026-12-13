import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Check, Heart, ShieldCheck } from "lucide-react";
import Logo from "@/components/Logo";

const passos = [
  {
    titulo: "Diagnóstico",
    texto: "a Sofia faz 6 perguntas rápidas e indica o caminho que mais combina com você hoje.",
  },
  {
    titulo: "Sua trilha",
    texto:
      "cada caminho tem uma sequência de especialistas de IA. Você conversa com um de cada vez, no seu ritmo.",
  },
  {
    titulo: "Tudo conectado",
    texto: "o que você conta para um especialista de IA, os próximos já sabem. Você não precisa repetir sua história.",
  },
  {
    titulo: "Seus projetos",
    texto: "organize mais de um negócio no programa e acompanhe o progresso de cada um.",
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

const Conheca = () => {
  return (
    <div className="min-h-screen bg-background animate-fade-in">
      <Helmet>
        <title>desperta. | Programa guiado com especialistas de IA para mulheres criarem seu negócio digital</title>
        <meta name="description" content="desperta. | Programa guiado com especialistas de IA para mulheres criarem seu negócio digital" />
        <link rel="canonical" href="https://sejadesperta.lovable.app/conheca" />
        <meta property="og:title" content="desperta. | Programa guiado com especialistas de IA para mulheres criarem seu negócio digital" />
        <meta property="og:description" content="desperta. | Programa guiado com especialistas de IA para mulheres criarem seu negócio digital" />
        <meta property="og:url" content="https://sejadesperta.lovable.app/conheca" />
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
          <h1 className="flex justify-center mt-6 mb-5">
            <Logo size={84} light />
          </h1>
          <p className="font-display text-secondary text-2xl sm:text-[28px] leading-snug mb-6">
            Seu talento. Seu negócio. Seu futuro.
          </p>
          <p
            className="text-[15px] sm:text-base leading-relaxed max-w-xl mx-auto"
            style={{ color: "hsl(var(--primary-foreground) / 0.8)" }}
          >
            O desperta. é um programa guiado, com especialistas de IA, que te leva passo a passo do zero ao seu negócio digital e à primeira venda.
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

        <section aria-labelledby="o-que-recebe">
          <h2 id="o-que-recebe" className="font-display text-foreground text-3xl sm:text-4xl mb-6 text-center">
            O que você recebe
          </h2>
          <ul className="bg-card rounded-3xl border border-border p-6 sm:p-8 space-y-5">
            {[
              "Trilha guiada com especialistas de IA, um passo de cada vez",
              "Diagnóstico com a Sofia para descobrir o seu caminho",
              "Serena, para o lado emocional, sempre à mão",
              "Grupo de mulheres que estão no mesmo caminho",
              "Suporte no WhatsApp",
              "1.500 mensagens por mês com os especialistas",
              "Funciona no celular, como aplicativo",
            ].map((beneficio) => (
              <li key={beneficio} className="flex items-start gap-3 text-sm sm:text-[15px] leading-relaxed text-foreground">
                <span className="flex-shrink-0 rounded-full bg-secondary text-primary p-1 mt-0.5" aria-hidden="true">
                  <Check size={16} />
                </span>
                {beneficio}
              </li>
            ))}
          </ul>
        </section>

        <section id="planos" aria-labelledby="titulo-planos" className="scroll-mt-6">
          <div className="text-center mb-8">
            <p className="inline-block rounded-pill bg-secondary px-5 py-2 text-xs sm:text-sm font-semibold text-primary mb-4">
              Preço de fundadora: só para as primeiras 100 alunas
            </p>
            <h2 id="titulo-planos" className="font-display text-foreground text-3xl sm:text-4xl">
              Escolha seu plano
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 items-stretch">
            <article aria-labelledby="plano-anual" className="relative flex flex-col rounded-3xl bg-primary text-primary-foreground p-6 sm:p-8 shadow-card border-2 border-gold">
              <span className="self-start rounded-pill bg-gold px-3 py-1 text-xs font-semibold text-wine-dark mb-6">
                Mais vantajoso
              </span>
              <h3 id="plano-anual" className="text-sm font-semibold tracking-[0.16em] mb-4">ANUAL</h3>
              <p className="font-display text-4xl leading-tight">R$ 479 <span className="text-2xl">à vista</span></p>
              <p className="text-sm mt-3">ou 12x de R$ 49,54 no cartão</p>
              <p className="text-xs leading-relaxed text-primary-foreground/70 mt-6 mb-8">
                Depois das 100 vagas: <span className="line-through">R$ 679 (12x de R$ 70,22)</span>
              </p>
              <a href="https://pay.kiwify.com.br/e9x8g4T" target="_blank" rel="noopener" className="mt-auto block rounded-pill bg-background text-primary px-4 py-3.5 text-center text-sm font-semibold hover:opacity-90 transition-opacity focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold">
                Quero o plano anual
              </a>
            </article>
            <article aria-labelledby="plano-mensal" className="flex flex-col rounded-3xl bg-card border border-border p-6 sm:p-8 sm:pt-[84px]">
              <h3 id="plano-mensal" className="text-sm font-semibold tracking-[0.16em] text-primary mb-4">MENSAL</h3>
              <p className="font-display text-4xl leading-tight text-primary">R$ 57,90 <span className="text-2xl">por mês</span></p>
              <p className="text-sm text-muted-foreground mt-3">cancele quando quiser</p>
              <p className="text-xs leading-relaxed text-muted-foreground mt-6 mb-8">
                Depois das 100 vagas: R$ 77,90 por mês
              </p>
              <a href="https://pay.kiwify.com.br/y3ZgAeg" target="_blank" rel="noopener" className="mt-auto block rounded-pill border border-primary text-primary px-4 py-3.5 text-center text-sm font-semibold hover:bg-primary/5 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">
                Quero o plano mensal
              </a>
            </article>
          </div>
          <p className="flex items-start justify-center gap-2 text-center text-xs sm:text-sm leading-relaxed text-muted-foreground mt-6">
            <ShieldCheck size={18} className="flex-shrink-0 text-primary mt-0.5" aria-hidden="true" />
            <span>Garantia de 7 dias. Pagamento seguro pela Kiwify (cartão, boleto ou Pix).</span>
          </p>
        </section>

        {/* Nota */}
        <p
          className="text-[13px] leading-relaxed text-muted-foreground text-center max-w-xl mx-auto pl-4 pr-4 py-3 rounded-xl"
          style={{ border: "1px dashed hsl(var(--gold) / 0.6)" }}
        >
          O desperta. não promete faturamento nem prazo. Ele te ajuda a dar o próximo passo com clareza.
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
            href="#planos"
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
