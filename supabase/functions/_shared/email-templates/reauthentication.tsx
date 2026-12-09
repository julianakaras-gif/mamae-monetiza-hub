/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Text,
} from 'npm:@react-email/components@0.0.22'

interface ReauthenticationEmailProps {
  token: string
}

export const ReauthenticationEmail = ({ token }: ReauthenticationEmailProps) => (
  <Html lang="pt-BR" dir="ltr">
    <Head />
    <Preview>Seu código de verificação</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={brand}>desperta.</Text>
        <Heading style={h1}>Confirme sua identidade</Heading>
        <Text style={text}>Use o código abaixo para confirmar sua identidade:</Text>
        <Text style={codeStyle}>{token}</Text>
        <Text style={footer}>
          Este código expira em breve. Se você não fez esse pedido, pode ignorar
          este e-mail.
        </Text>
      </Container>
    </Body>
  </Html>
)

export default ReauthenticationEmail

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
const codeStyle = {
  fontFamily: 'Courier, monospace',
  fontSize: '24px',
  fontWeight: 'bold' as const,
  color: '#7A2E43',
  letterSpacing: '4px',
  margin: '0 0 30px',
}
const footer = { fontSize: '12px', color: '#7A6467', margin: '30px 0 0' }
