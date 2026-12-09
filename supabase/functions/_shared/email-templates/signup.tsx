/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Link,
  Preview,
  Text,
} from 'npm:@react-email/components@0.0.22'

interface SignupEmailProps {
  siteName: string
  siteUrl: string
  recipient: string
  confirmationUrl: string
}

export const SignupEmail = ({
  siteName,
  siteUrl,
  recipient,
  confirmationUrl,
}: SignupEmailProps) => (
  <Html lang="pt-BR" dir="ltr">
    <Head>
      <style>{darkModeCss}</style>
    </Head>
    <Preview>Confirme seu e-mail para acessar o {siteName}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={brand}>desperta.</Text>
        <Heading style={h1}>Confirme seu e-mail</Heading>
        <Text style={text}>
          Obrigada por se cadastrar no{' '}
          <Link href={siteUrl} style={link}>
            <strong>{siteName}</strong>
          </Link>
          !
        </Text>
        <Text style={text}>
          Para confirmar seu endereço de e-mail (
          <Link href={`mailto:${recipient}`} style={link}>
            {recipient}
          </Link>
          ) e começar, clique no botão abaixo:
        </Text>
        <Button className="dm-btn" style={button} href={confirmationUrl}>
          Confirmar e-mail
        </Button>
        <Text style={footer}>
          Se você não criou uma conta, pode ignorar este e-mail.
        </Text>
      </Container>
    </Body>
  </Html>
)

export default SignupEmail

const main = { backgroundColor: '#ffffff', fontFamily: 'Montserrat, Arial, sans-serif' }
const container = {
  padding: '32px 28px',
  backgroundColor: '#FBF6F3',
  border: '1px solid #F0D9D3',
  borderRadius: '12px',
}
const brand = {
  color: '#7A2E43',
  fontFamily: 'Cormorant Garamond, Georgia, serif',
  fontSize: '28px',
  fontWeight: 'bold' as const,
  margin: '0 0 24px',
}
const h1 = {
  color: '#4F1D2C',
  fontFamily: 'Cormorant Garamond, Georgia, serif',
  fontSize: '30px',
  fontWeight: 'bold' as const,
  margin: '0 0 20px',
}
const text = {
  fontSize: '14px',
  color: '#3D2A2E',
  lineHeight: '1.6',
  margin: '0 0 25px',
}
const link = { color: '#7A2E43', textDecoration: 'underline' }
const button = {
  backgroundColor: '#7A2E43',
  color: '#FBF6F3',
  fontSize: '14px',
  fontWeight: 'bold' as const,
  border: '1px solid #7A2E43',
  borderRadius: '8px',
  padding: '12px 20px',
  textDecoration: 'none',
}
const footer = { fontSize: '12px', color: '#7A6467', margin: '30px 0 0' }
// Rendered as a text child, which React may HTML-escape: keep this CSS free of >, &, and quotes.
const darkModeCss = `
  @media (prefers-color-scheme: dark) {
    .dm-btn { background-color: #4F1D2C !important; color: #FBF6F3 !important; border-color: #4F1D2C !important; }
  }
  [data-ogsc] .dm-btn { background-color: #4F1D2C !important; color: #FBF6F3 !important; border-color: #4F1D2C !important; }
  [data-ogsb] .dm-btn { background-color: #4F1D2C !important; color: #FBF6F3 !important; border-color: #4F1D2C !important; }
`
