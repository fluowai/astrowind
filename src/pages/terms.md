---
title: 'Termos de Uso'
layout: '~/layouts/MarkdownLayout.astro'
---

_Última atualização_: 30 de dezembro de 2026

> **Nota de governança.** Este documento é um modelo base em português brasileiro para a plataforma **LançaPage**. Ele deve ser revisado por assessoria jurídica com os dados da empresa operadora antes da ativação de cobranças públicas.

Estes Termos de Uso regulam o acesso e a utilização da plataforma **LançaPage**, um SaaS multi-tenant para criação, versionamento, publicação e comercialização de landing pages.

## 1. Objeto do serviço

A **LançaPage** disponibiliza:

- catálogo de templates de landing pages otimizados para performance, SEO e conversão;
- painel multi-tenant (`/dashboard`) com autenticação real, controle de acesso por papéis (`owner`, `admin`, `member`), versionamento, publicação/despublicação, rollback e captura de leads;
- gerenciamento de domínios customizados com verificação DNS (TXT + CNAME);
- fluxo de contratação para planos recorrentes (**Starter**, **Pro** e **Agência**) ou compra avulsa de template via gateways plugáveis (**Stripe**, **Mercado Pago** ou **Asaas**).

## 2. Planos, pagamentos e webhooks

Os valores exibidos na plataforma estão em Reais (BRL) e seguem as condições apresentadas em [Planos](/pricing) e [Checkout](/checkout). O valor final de cada pedido é sempre recalculado no servidor.

- **Aprovação real**: direitos de plano e publicação só são liberados após confirmação via webhook assinado pelo gateway configurado no servidor. Quando as credenciais do gateway não estão configuradas no ambiente, o checkout retorna HTTP `503 NOT_CONFIGURED` sem aprovar pedidos.
- **Cancelamento**: regras comerciais de renovação, estorno e cancelamento devem ser detalhadas conforme contrato e política do gateway adotado antes do lançamento público.

## 3. Conteúdo e responsabilidade do cliente

O usuário declara possuir direitos de uso sobre os textos, marcas e materiais publicados em suas landing pages e compromete-se a não veicular conteúdo ilícito, enganoso ou que viole direitos de terceiros.

## 4. Propriedade intelectual

Os componentes originais do repositório base (AstroWind) mantêm sua licença MIT. A identidade visual, copywriting e código SaaS customizado podem ser mantidos ou licenciados pela operação responsável.

## 5. Disponibilidade e suporte

O contato comercial e técnico pode ser feito pelo formulário em [Contato](/contact). Antes da abertura comercial pública, recomenda-se configurar domínio com HTTPS, backup automático do PostgreSQL, monitoramento de `/api/health` e `/api/ready` e revisão jurídica destes termos.

## 6. Legislação aplicável

Estes termos são regidos pela legislação brasileira.
