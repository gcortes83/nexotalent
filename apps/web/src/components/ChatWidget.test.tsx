import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { ChatConversation, ChatConversationList, ChatMessage } from '../api/types';
import { SessionProvider } from '../auth/session';
import { I18nProvider } from '../i18n';
import { fakeApi } from '../test/fake-api';
import { ana } from '../test/fixtures';
import { ChatWidget } from './ChatWidget';

const conv: ChatConversation = {
  id: 'chat_1', jobId: 'job_backend_node', jobTitle: 'Backend Engineer Node.js', organizationName: 'Fintech Ejemplo S.A.',
  candidateName: 'Ana Ejemplo', status: 'bot', needsRecruiter: false, unreadCount: 2,
  lastMessageAt: '2026-11-17T12:00:00.000Z', lastMessagePreview: 'El rango es de US$4,100 a US$5,500', lastSender: 'bot',
};
const list = (overrides: Partial<ChatConversationList> = {}): ChatConversationList => ({
  items: [conv], unreadCount: 2, needsRecruiterCount: 0, ...overrides,
});
const msg = (id: string, sender: ChatMessage['sender'], text: string): ChatMessage => ({
  id, conversationId: 'chat_1', sender, kind: 'text', text, attachment: null, contact: null, createdAt: '2026-11-17T12:00:00.000Z',
});
const messages = [msg('m1', 'candidate', '¿Cuál es el sueldo?'), msg('m2', 'bot', 'El rango es de US$4,100 a US$5,500 al mes.')];

function renderWidget({ token }: { token?: string } = {}) {
  if (token) localStorage.setItem('nexo.token', token);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const router = createMemoryRouter([{ path: '*', element: <ChatWidget intervalMs={60_000} /> }], { initialEntries: ['/'] });
  return render(
    <I18nProvider lang="es">
      <QueryClientProvider client={qc}>
        <SessionProvider>
          <RouterProvider router={router} />
        </SessionProvider>
      </QueryClientProvider>
    </I18nProvider>,
  );
}

const candidateApi = (extra: Parameters<typeof fakeApi>[0] = {}) =>
  fakeApi({
    'GET /v1/me': () => ({ body: ana }),
    'GET /v1/chat/conversations': () => ({ body: list() }),
    'GET /v1/chat/conversations/chat_1/messages': () => ({ body: { conversation: { ...conv, unreadCount: 0 }, items: messages } }),
    ...extra,
  });

describe('ChatWidget', () => {
  it('sin sesión no renderiza nada', async () => {
    fakeApi({});
    const { container } = renderWidget();
    await act(async () => {});
    expect(screen.queryByRole('button', { name: 'Abrir chat' })).not.toBeInTheDocument();
    expect(container).toBeEmptyDOMElement();
  });

  it('con sesión muestra el lanzador y el contador de no leídos', async () => {
    candidateApi();
    renderWidget({ token: 'tkn' });
    expect(await screen.findByRole('button', { name: /Abrir chat/ })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Abrir chat · 2 mensajes sin leer' })).toBeInTheDocument();
  });

  it('la burbuja de bienvenida menciona #Reclutador y se puede cerrar', async () => {
    candidateApi();
    renderWidget({ token: 'tkn' });
    const close = await screen.findByRole('button', { name: 'Cerrar aviso del chat' });
    expect(screen.getAllByText(/#Reclutador/).length).toBeGreaterThan(0);
    await userEvent.click(close);
    expect(screen.queryByRole('button', { name: 'Cerrar aviso del chat' })).not.toBeInTheDocument();
    expect(screen.queryAllByText(/#Reclutador/)).toHaveLength(0);
  });

  it('abre el diálogo, lista conversaciones y muestra los mensajes con la marca de agua', async () => {
    const { calls } = candidateApi();
    renderWidget({ token: 'tkn' });
    await userEvent.click(await screen.findByRole('button', { name: /Abrir chat/ }));

    const dialog = await screen.findByRole('dialog', { name: 'Chat de NexoTalent' });
    await userEvent.click(await within(dialog).findByRole('button', { name: /Backend Engineer Node\.js/ }));

    const log = await within(dialog).findByRole('log', { name: 'Mensajes' });
    expect(await within(log).findByText('¿Cuál es el sueldo?')).toBeInTheDocument();
    expect(within(log).getByText(/US\$4,100 a US\$5,500/)).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'GET' && c.url.startsWith('/v1/chat/conversations/chat_1/messages'))).toBe(true);
    expect(within(dialog).getAllByText(/#Reclutador/).length).toBeGreaterThan(0);

    const input = within(dialog).getByLabelText('Escribe un mensaje');
    expect(input.getAttribute('placeholder')).toContain('#Reclutador');
    expect(within(dialog).getByLabelText('Adjuntar imagen o documento')).toHaveAttribute('type', 'file');
    expect(within(dialog).getByRole('button', { name: 'Compartir mis datos de contacto' })).toBeInTheDocument();
  });

  it('envía un mensaje de texto con el idioma activo', async () => {
    const { calls } = candidateApi({
      'POST /v1/chat/conversations/chat_1/messages': ({ body }) => ({
        status: 201,
        body: { items: [msg('m3', 'candidate', (body as { text: string }).text), msg('m4', 'bot', 'Es una vacante remota.')] },
      }),
    });
    renderWidget({ token: 'tkn' });
    await userEvent.click(await screen.findByRole('button', { name: /Abrir chat/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Chat de NexoTalent' });
    await userEvent.click(await within(dialog).findByRole('button', { name: /Backend Engineer Node\.js/ }));
    await within(dialog).findByRole('log', { name: 'Mensajes' });

    await userEvent.type(within(dialog).getByLabelText('Escribe un mensaje'), '¿Es remoto?');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Enviar' }));

    await waitFor(() => {
      const sent = calls.find((c) => c.method === 'POST' && c.url === '/v1/chat/conversations/chat_1/messages');
      expect(sent?.body).toEqual({ kind: 'text', text: '¿Es remoto?', lang: 'es' });
    });
  });

  it('el botón de sonido alterna entre silenciar y activar', async () => {
    candidateApi();
    renderWidget({ token: 'tkn' });
    await userEvent.click(await screen.findByRole('button', { name: /Abrir chat/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Chat de NexoTalent' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Silenciar sonidos' }));
    expect(within(dialog).getByRole('button', { name: 'Activar sonidos' })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Activar sonidos' }));
    expect(within(dialog).getByRole('button', { name: 'Silenciar sonidos' })).toBeInTheDocument();
  });

  it('el evento nexo:open-chat abre el widget y la conversación de la vacante', async () => {
    const { calls } = candidateApi({
      'POST /v1/chat/conversations': () => ({ status: 201, body: { conversation: conv, created: true } }),
    });
    renderWidget({ token: 'tkn' });
    await screen.findByRole('button', { name: /Abrir chat/ });

    act(() => {
      window.dispatchEvent(new CustomEvent('nexo:open-chat', { detail: { jobId: 'job_backend_node' } }));
    });

    expect(await screen.findByRole('dialog', { name: 'Chat de NexoTalent' })).toBeInTheDocument();
    await waitFor(() => {
      const opened = calls.find((c) => c.method === 'POST' && c.url === '/v1/chat/conversations');
      expect(opened?.body).toEqual({ jobId: 'job_backend_node', lang: 'es' });
    });
  });
});

describe('ChatWidget · errores visibles', () => {
  it('si la vacante no admite chat, el panel muestra el error', async () => {
    candidateApi({
      'POST /v1/chat/conversations': () => ({ status: 404, body: { type: 'https://nexotalent.example.com/problems/not-found', title: 'Vacante no encontrado', status: 404 } }),
    });
    renderWidget({ token: 'tkn' });
    await screen.findByRole('button', { name: /Abrir chat/ });
    act(() => {
      window.dispatchEvent(new CustomEvent('nexo:open-chat', { detail: { jobId: 'job_draft' } }));
    });
    const dialog = await screen.findByRole('dialog', { name: 'Chat de NexoTalent' });
    expect(await within(dialog).findByRole('alert')).toBeInTheDocument();
  });
});
