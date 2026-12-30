---
title: 'Política de Privacidade'
layout: '~/layouts/MarkdownLayout.astro'
---

_Última atualização_: 30 de dezembro de 2026

> **Aviso de modo demonstração.** Esta política é um modelo base alinhado à Lei Geral de Proteção de Dados (LGPD — Lei nº 13.709/2018) para a aplicação **LançaPage**. Substitua os dados da empresa controladora e revise juridicamente antes de operar em produção.

A **LançaPage** valoriza a privacidade de visitantes, leads e clientes. Este documento explica como informações são tratadas nesta aplicação.

## 1. Funcionamento em modo demonstração local

Enquanto `PUBLIC_CHECKOUT_MODE=demo` estiver ativo:

- os dados preenchidos no **Checkout & Briefing** (`/checkout`) e gerenciados no **Painel** (`/dashboard`) são gravados apenas no `localStorage` do seu navegador (`lancapage_orders_v1` e `lancapage_pages_v1`);
- o formulário de **Contato** (`/contact`) apenas valida e confirma localmente o envio em tela, sem transmissão a servidor externo;
- nenhum dado de cartão de crédito, senha bancária ou chave de produção é coletado ou armazenado;
- você pode apagar os registros locais nas configurações do navegador; a opção de restaurar dados demo do painel substitui os registros por dados ilustrativos.

## 2. Dados tratados em produção (após integração)

Ao conectar backend, banco de dados (ex.: Supabase) e gateway de pagamento (ex.: Stripe, Mercado Pago ou Asaas), os seguintes dados podem ser tratados para execução de contrato e atendimento:

- identificação e contato (nome, e-mail, WhatsApp e empresa);
- informações de briefing (objetivo da campanha, público-alvo, oferta, domínio desejado e referências);
- registros técnicos mínimos de pedido, status de pagamento e prevenção a fraude (dados sensíveis de pagamento permanecem sob responsabilidade do gateway certificado PCI-DSS);
- métricas agregadas de navegação, se forem implementadas com consentimento aplicável.

## 3. Direitos do titular (LGPD)

Em conformidade com a LGPD, o titular pode solicitar confirmação de tratamento, acesso, correção, anonimização, portabilidade ou eliminação de seus dados pessoais, bem como revogar consentimentos previamente concedidos.

## 4. Cookies e armazenamento local

O tema selecionado (claro/escuro) e os registros de demonstração utilizam armazenamento local do navegador. Não há cookies de publicidade de terceiros ativados por padrão.

## 5. Segurança

Em produção, recomenda-se uso obrigatório de HTTPS, variáveis de ambiente protegidas no provedor de hospedagem (nunca commitadas no repositório), autenticação segura e controle de acesso baseado em funções (RLS no Supabase).

## 6. Contato do encarregado (DPO)

O formulário de [Contato](/contact) é apenas demonstrativo e não envia mensagens. Antes do lançamento, configure um canal real de contato para exercício dos direitos dos titulares e informe aqui os dados do controlador e do encarregado, quando aplicável.
