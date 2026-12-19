let invisible = false;

RegisterCommand('invis', () => {
  invisible = !invisible;
  SetEntityVisible(PlayerPedId(), !invisible, false);
  emit('chat:addMessage', { args: [`Невидимость: ${invisible ? 'включена' : 'выключена'}`] });
}, false);