<script lang="ts">
  import { t } from '$lib/i18n';
  // Invitación beta (E19), distinta de la bienvenida del inicio (U11). U29: deja
  // de ser un diálogo; ocupa el hueco de la franja de entrada, como la
  // bienvenida. La lógica no cambia: el nombre entra como texto, nunca como
  // HTML, y cerrar hace que la página quite beta/nombre de la URL.
  import FranjaCabeza from '$lib/components/home/FranjaCabeza.svelte';
  import Button from '$lib/ui/Button.svelte';
  import { user } from '$lib/stores/authStore';
  import { BETA_FEEDBACK_EMAIL, BETA_INVITATION_COPY } from '$lib/domain/betaInvitation';

  type Props = {
    name?: string | null;
    onclose?: () => void;
  };

  let { name = null, onclose }: Props = $props();

  const reportLoginHref = `/auth/login?redirect=${encodeURIComponent('/reportar')}`;
</script>

<FranjaCabeza
  id="beta-title"
  titulo={name ? t('bienvenida.hola', { nombre: name }) : BETA_INVITATION_COPY.genericTitle}
  texto={BETA_INVITATION_COPY.body}
  closeLabel={t('bienvenida.cerrarInvitacionBeta')}
  {onclose}
  data-beta-invitation
>
  {#if BETA_INVITATION_COPY.launchDate}<p>{BETA_INVITATION_COPY.launchDate}</p>{/if}
  <Button variant="accent" href={`mailto:${BETA_FEEDBACK_EMAIL}`}>{t('bienvenida.escribirA', { correo: BETA_FEEDBACK_EMAIL })}</Button>
  {#if $user}
    <Button variant="secondary" href="/reportar">{t('comun.reportarUnProblema')}</Button>
  {:else}
    <Button variant="secondary" href={reportLoginHref}>{t('bienvenida.iniciarSesionParaReportarUnProblema')}</Button>
  {/if}
</FranjaCabeza>
