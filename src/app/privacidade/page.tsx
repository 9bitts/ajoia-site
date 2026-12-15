import Link from "next/link";
import { siteConfig } from "@/data/site";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Política de Privacidade",
  description:
    "Como a Ajoia Brasil trata dados pessoais, em conformidade com a Lei Geral de Proteção de Dados.",
  path: "/privacidade",
});

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-12 md:py-16">
      <p className="text-[11px] uppercase tracking-[0.22em] text-mist-dim">Institucional</p>
      <h1 className="mt-2 font-display text-4xl text-[var(--text)] md:text-5xl">
        Política de Privacidade
      </h1>
      <div className="prose-ajoia mt-10 max-w-none">
        <p>
          A {siteConfig.name} — {siteConfig.tagline} —, CNPJ {siteConfig.cnpj}, com sede em Belo
          Horizonte/MG, é a responsável pelo tratamento dos dados pessoais deste portal. O contato é{" "}
          {siteConfig.email}. A associação segue a Lei nº 13.709/2018 (Lei Geral de Proteção de
          Dados Pessoais).
        </p>
        <p>
          Conta da redação: nome, e-mail, senha (somente o hash) e o texto das matérias. O acesso
          existe para publicar. A senha não é guardada em claro.
        </p>
        <p>
          Cadastro de associado: nome completo, nome profissional, CPF, nacionalidade, naturalidade,
          estado civil, data de nascimento, profissão, registro profissional, endereço, filiação,
          e-mail, minibio, fotos e cópia de documento. A associação usa esses dados para o registro
          interno e a carteira. Eles não entram no site nem viram página de colunista. Quem vê a
          ficha é a diretoria, na área restrita.
        </p>
        <p>
          Contato: nome, e-mail, assunto e mensagem, para responder o leitor. Essas mensagens ficam
          até 12 meses e depois são apagadas.
        </p>
        <p>
          Newsletter: o e-mail só entra na lista depois da confirmação. O endereço confirmado
          também fica na Resend, que faz o envio da edição. O link de saída vale a qualquer
          momento e apaga o endereço no portal e na Resend. Pedidos não confirmados saem em 14
          dias.
        </p>
        <p>
          Aviso de matéria nova: se você tocar em Ativar, o navegador cria um endereço técnico
          para receber o aviso quando uma matéria entra no ar. No iPhone, isso só funciona com o
          site instalado na Tela de Início. Não pedimos nome nem e-mail.
          Desativar nas configurações do navegador encerra o envio. Quando o navegador recusa o
          aviso, esse endereço sai do portal.
        </p>
        <p>
          Medição: o Analytics só carrega se você aceitar o aviso. A recusa é o padrão. Não vendemos
          lista nem dados de leitores.
        </p>
        <p>
          Para pedir acesso, correção ou exclusão dos seus dados, escreva para {siteConfig.email}{" "}
          com o assunto “Dados pessoais”. A redação responde pelo mesmo e-mail.
        </p>
        <p>
          O uso do conteúdo do site está nos <Link href="/termos-de-uso">termos de uso</Link>.
        </p>
      </div>
    </div>
  );
}
