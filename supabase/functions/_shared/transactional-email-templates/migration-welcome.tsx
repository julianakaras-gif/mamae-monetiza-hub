import * as React from 'npm:react@18.3.1'
import { Body, Button, Container, Head, Html, Link, Preview, Section, Text } from 'npm:@react-email/components@0.0.22'
import type { TemplateEntry } from './registry.ts'
import { firstName, formatDateBr } from '../email-text.ts'
import { brand, button, buttonWrap, container, link, main, strong, text } from './brand.ts'

interface Props {
  name?: string
  plan?: string
  link?: string
  accessUntil?: string | null
}

const SITE = 'https://sejadesperta.lovable.app'
const SUBJECT = 'Mamãe Monetiza: seu acesso ao desperta. está liberado'

const SiteLink = () => <Link href={SITE} style={link}>sejadesperta.lovable.app</Link>

const MigrationWelcomeEmail = ({ name, plan, link: createLink, accessUntil }: Props) => {
  const first = firstName(name)
  const until = formatDateBr(accessUntil)
  const anual = plan === 'anual'
  return (
    <Html lang="pt-BR" dir="ltr">
      <Head />
      <Preview>Crie sua senha e entre no desperta.</Preview>
      <Body style={main}>
        <Container style={container}>
          <Text style={brand}>desperta.</Text>
          <Text style={text}>{first ? `Oi, ${first}!` : 'Oi!'}</Text>
          <Text style={text}>
            Você está recebendo este e-mail porque é aluna do Método Mamãe Monetiza. Aqui é a Ju, criadora do Método.
          </Text>
          <Text style={text}>
            A OpenAI desligou os GPTs personalizados do ChatGPT em 11/12, e os robôs do Método ganharam uma casa nova: o
            desperta., um programa guiado com especialistas de IA que eu criei para eles. Hoje ele abriu, e sua conta já está criada.
          </Text>
          <Text style={text}>
            Clique no botão abaixo para criar sua senha. Depois é só entrar em <SiteLink /> com este mesmo e-mail.
          </Text>
          <Section style={buttonWrap}>
            <Button style={button} href={createLink || `${SITE}/login`}>Criar minha senha</Button>
          </Section>
          <Text style={text}>
            Se o botão não funcionar mais, entre em <SiteLink />, clique em "Esqueceu?" e peça um link novo.
          </Text>
          {anual ? (
            <>
              <Text style={text}>
                O que tem lá dentro: os robôs que você já conhece, organizados em trilhas, com memória entre eles.
              </Text>
              <Text style={strong}>Sobre o seu acesso:</Text>
              <Text style={text}>
                Seu plano era de 1 ano, e eu vou respeitar isso: o acesso ao desperta. vai até completar 1 ano da sua
                compra. Para quem comprou há mais tempo e já estava perto do fim do ano, garanti pelo menos 30 dias,
                até 13/01/2027, para você conhecer o programa com calma.
              </Text>
              {until ? <Text style={strong}>Seu acesso vai até {until}.</Text> : null}
              <Text style={text}>O limite é de 1.500 mensagens por mês.</Text>
            </>
          ) : (
            <>
              <Text style={text}>
                O que tem lá dentro: os robôs que você já conhece, organizados em trilhas, com memória entre eles. O
                que você conta para um, o próximo já sabe.
              </Text>
              <Text style={strong}>Sobre o seu acesso, com toda a sinceridade:</Text>
              <Text style={text}>
                Você comprou o Método com acesso vitalício, e o Método foi construído em cima dos GPTs do ChatGPT. Com
                o desligamento feito pela OpenAI, o Método como ele era deixa de existir. O programa tem um custo que eu
                pago a cada mensagem enviada, então eu não consigo manter acesso ilimitado para sempre.
              </Text>
              <Text style={text}>
                O que eu posso fazer, e estou fazendo: você tem 6 meses de acesso completo ao desperta., sem pagar
                nada, até 14/06/2027. O limite é de 1.500 mensagens por mês, o mesmo de quem assina.
              </Text>
            </>
          )}
          <Text style={text}>Qualquer dúvida, é só me chamar.</Text>
          <Text style={text}>Ju</Text>
        </Container>
      </Body>
    </Html>
  )
}

export const template = {
  component: MigrationWelcomeEmail,
  subject: SUBJECT,
  displayName: 'Boas-vindas ao desperta. (migração)',
  previewData: { name: 'Ana Silva', plan: 'anual', link: SITE, accessUntil: '2027-03-11T02:59:59.000Z' },
} satisfies TemplateEntry
