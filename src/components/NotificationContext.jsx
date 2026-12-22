import React, { createContext, useContext, useState, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import Dialog from './Dialog';
import './Notifications.css';

const NotificationContext = createContext(null);

export const useNotifications = () => {
    const ctx = useContext(NotificationContext);
    if (!ctx) throw new Error("useNotifications debe usarse dentro de NotificationProvider");
    return ctx;
};

// En pantalla completa el navegador solo pinta el elemento ampliado: los avisos
// deben colgarse de él o no se verían (y el diálogo dejaría la app esperando).
const anfitrion = () => {
    const el = document.fullscreenElement;
    return el && el !== document.documentElement ? el : document.body;
};

const TITULOS = { xp: 'Progreso', achievement: 'Listo', result: 'Resultado' };

let nextNotificationId = 0;

export const NotificationProvider = ({ children }) => {
    const [notifications, setNotifications] = useState([]);
    const [dialog, setDialog] = useState({ isOpen: false });
    const [host, setHost] = useState(() => document.body);

    const notify = useCallback((msg, type = 'xp', icon = '⭐') => {
        // Contador incremental: Date.now() colisionaba si llegaban dos
        // notificaciones en el mismo milisegundo (keys duplicadas).
        const id = ++nextNotificationId;
        setHost(anfitrion());
        setNotifications((prev) => [...prev, { id, msg, type, icon }]);

        setTimeout(() => {
            setNotifications((prev) => prev.filter((n) => n.id !== id));
        }, 4000);
    }, []);

    const showDialog = useCallback((config) => {
        setHost(anfitrion());
        return new Promise((resolve) => {
            setDialog({
                ...config,
                isOpen: true,
                onConfirm: () => {
                    setDialog({ isOpen: false });
                    resolve(true);
                },
                onCancel: () => {
                    setDialog({ isOpen: false });
                    resolve(false);
                }
            });
        });
    }, []);

    const value = useMemo(() => ({
        notify,
        alert: (title, message) => showDialog({ title, message, type: 'alert' }),
        // `accion` nombra el botón («Borrar lista») para no obligar a releer la pregunta.
        confirm: (title, message, accion) => showDialog({ title, message, type: 'confirm', accion }),
    }), [notify, showDialog]);

    return (
        <NotificationContext.Provider value={value}>
            {children}
            {createPortal(<>
            <div className="notification-container" role="status" aria-live="polite">
                <AnimatePresence>
                    {notifications.map((n) => (
                        <NotificationItem key={n.id} notification={n} />
                    ))}
                </AnimatePresence>
            </div>
            <Dialog {...dialog} />
            </>, host)}
        </NotificationContext.Provider>
    );
};

const NotificationItem = ({ notification }) => (
    // Animated with motion (already on the critical path) instead of gsap, so the
    // always-mounted provider no longer pulls gsap into the initial bundle.
    <motion.div
        layout
        initial={{ x: 100, opacity: 0, scale: 0.8 }}
        animate={{ x: 0, opacity: 1, scale: 1 }}
        exit={{ x: 50, opacity: 0, scale: 0.9 }}
        transition={{ duration: 0.45, ease: [0.34, 1.56, 0.64, 1] }}
        className={`notification ${notification.type}`}
    >
        <div className="notification-icon">{notification.icon}</div>
        <div className="notification-content">
            <div className="notification-title">{TITULOS[notification.type] || 'Aviso'}</div>
            <div className="notification-msg">{notification.msg}</div>
        </div>
    </motion.div>
);
