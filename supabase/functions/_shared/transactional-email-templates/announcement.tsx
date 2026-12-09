import * as React from 'npm:react@18.3.1'
import { Body, Container, Head, Html, Preview, Text } from 'npm:@react-email/components@0.0.22'
import type { TemplateEntry } from './registry.ts'
import { parseBlocks, personalize } from '../email-text.ts'
import { brand, container, list, listItem, main, text } from './brand.ts'

interface Props {
  subject?: string
  body?: string
  name?: string
}

const DEFAULT_SUBJECT = 'Um aviso do desperta.'

const AnnouncementEmail = ({ subject, body, name }: Props) => {
  const blocks = parseBlocks(personalize(body || '', name))
  return (
    <Html lang="pt-BR" dir="ltr">
      <Head />
      <Preview>{subject || DEFAULT_SUBJECT}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Text style={brand}>desperta.</Text>
          {blocks.map((b, i) =>
            b.type === 'ul' ? (
              <ul key={i} style={list}>
                {b.items.map((item, j) => (
                  <li key={j} style={listItem}>{item}</li>
                ))}
              </ul>
            ) : (
              <Text key={i} style={text}>{b.text}</Text>
            ),
          )}
        </Container>
      </Body>
    </Html>
  )
}

export const template = {
  component: AnnouncementEmail,
  subject: (data: Record<string, any>) => (typeof data.subject === 'string' && data.subject.trim()) || DEFAULT_SUBJECT,
  displayName: 'Aviso para alunas migradas',
  previewData: {
    subject: 'Mamãe Monetiza: os robôs vão mudar de casa (e você vai junto)',
    name: 'Ana Silva',
    body: 'Oi, {nome}!\n\nPreciso te contar uma coisa importante.\n\nO que vai acontecer:\n\n- Sexta, 11/12: os robôs saem do ar no ChatGPT.\n- Segunda, 14/12: o desperta. abre.\n\nUm beijo,\n\nJu',
  },
} satisfies TemplateEntry
