import { fireEvent, render, screen } from '@testing-library/react-native';
import { createStyles } from '../theme/styles';
import { lightColors } from '../theme/tokens';
import { NameModal } from './NameModal';

const renderModal = async (value: string, onSave = jest.fn()) => {
  await render(
    <NameModal
      colors={lightColors}
      confirmLabel="Save"
      onChange={jest.fn()}
      onSave={onSave}
      placeholder="Name"
      prompt="What should we call you?"
      styles={createStyles(lightColors)}
      title="Welcome"
      value={value}
      visible
    />,
  );
  return onSave;
};

describe('NameModal', () => {
  test('does not save an empty name', async () => {
    const onSave = await renderModal('   ');
    await fireEvent.press(screen.getByText('Save'));
    expect(onSave).not.toHaveBeenCalled();
  });

  test('saves a filled name', async () => {
    const onSave = await renderModal('Ana');
    await fireEvent.press(screen.getByText('Save'));
    expect(onSave).toHaveBeenCalledTimes(1);
  });
});
