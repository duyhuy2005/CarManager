import { App as AntApp, message as staticMessage, Modal as StaticModal } from 'antd';
import { useEffect } from 'react';

// antd chỉ áp được màu chủ đề cho message/Modal.confirm khi gọi qua App.useApp().
// Cầu nối này giữ bản đúng chủ đề, để các file vẫn gọi message.success(...) như cũ.
type MessageApi = typeof staticMessage;
type ModalApi = Pick<typeof StaticModal, 'confirm' | 'info' | 'success' | 'error' | 'warning'>;

let currentMessage: Partial<MessageApi> = staticMessage;
let currentModal: ModalApi = StaticModal;

export const message = new Proxy({} as MessageApi, {
  get: (_t, key: keyof MessageApi) => (currentMessage[key] ?? staticMessage[key]),
});

export const modal = new Proxy({} as ModalApi, {
  get: (_t, key: keyof ModalApi) => currentModal[key],
});

const Bridge = () => {
  const app = AntApp.useApp();
  useEffect(() => {
    currentMessage = app.message as Partial<MessageApi>;
    currentModal = app.modal as unknown as ModalApi;
    return () => {
      currentMessage = staticMessage;
      currentModal = StaticModal;
    };
  }, [app]);
  return null;
};

export const AntdStaticBridge = ({ children }: { children: React.ReactNode }) => (
  <AntApp component={false}>
    <Bridge />
    {children}
  </AntApp>
);
