# Comprobar la disponibilidad y apartar las unidades en una operación atómica

Dos invitados pueden ver disponible la última unidad de un regalo al mismo tiempo. PostgreSQL comprobará la disponibilidad y registrará la reserva provisional en una única operación atómica para impedir que ambos reserven esa unidad.

## Consecuencias

La reserva provisional descuenta las unidades durante 15 minutos. Confirmarla dentro del plazo conserva esas mismas unidades sin descontarlas dos veces. Una confirmación tardía no puede recuperar unidades liberadas al vencer el plazo.

Supabase Realtime actualizará la disponibilidad que ven los invitados. Si otro invitado ya apartó la última unidad, quien hizo la segunda solicitud recibirá un aviso de que ya no hay unidades disponibles, aunque su pantalla todavía mostrara una.

Reducir la cantidad deseada conserva las reservas existentes para que el resultado de la edición no revele información al destinatario. La disponibilidad mínima es cero. Si hay cuatro unidades reservadas y la cantidad deseada baja a dos, cancelar una sola unidad todavía deja tres comprometidas y ninguna disponible.
