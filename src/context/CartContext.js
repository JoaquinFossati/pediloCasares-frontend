import React, { createContext, useContext, useReducer } from 'react';

const CartContext = createContext(null);

const initialState = { items: [], comercioId: null, comercioNombre: '', costoEnvio: 0, comisionPorcentaje: 0, tipoEntrega: 'delivery' };

const reducer = (state, action) => {
  switch (action.type) {
    case 'ADD_ITEM': {
      const { producto, comercioId, comercioNombre, costoEnvio, comisionPorcentaje = 0, cantidad = 1, variantes = null } = action.payload;
      // Si es de otro comercio, resetear carrito
      if (state.comercioId && state.comercioId !== comercioId) {
        return {
          comercioId, comercioNombre, costoEnvio, comisionPorcentaje, tipoEntrega: state.tipoEntrega,
          items: [{ ...producto, cantidad, variantes }],
        };
      }
      const existing = state.items.find(i => i.id === producto.id);
      if (existing) {
        if (variantes !== null) {
          // Con variantes: reemplazar config completa (cantidad = nro de unidades de producto, ej: 1 docena)
          return {
            ...state, comercioId, comercioNombre, costoEnvio, comisionPorcentaje,
            items: state.items.map(i =>
              i.id === producto.id ? { ...i, variantes, cantidad } : i
            ),
          };
        }
        // Sin variantes: sumar cantidad
        return {
          ...state, comercioId, comercioNombre, costoEnvio, comisionPorcentaje,
          items: state.items.map(i =>
            i.id === producto.id ? { ...i, cantidad: existing.cantidad + cantidad } : i
          ),
        };
      }
      // Nuevo Ã­tem
      return {
        ...state, comercioId, comercioNombre, costoEnvio, comisionPorcentaje,
        items: [...state.items, { ...producto, cantidad, variantes }],
      };
    }
    case 'REMOVE_ITEM':
      return { ...state, items: state.items.filter(i => i.id !== action.payload) };

    case 'UPDATE_CANTIDAD': {
      const { id, cantidad } = action.payload;
      if (cantidad <= 0) {
        return { ...state, items: state.items.filter(i => i.id !== id) };
      }
      return {
        ...state,
        items: state.items.map(i => i.id === id ? { ...i, cantidad } : i),
      };
    }
    case 'UPDATE_OBSERVACIONES': {
      const { id, observaciones } = action.payload;
      return {
        ...state,
        items: state.items.map(i => i.id === id ? { ...i, observaciones } : i),
      };
    }
    case 'SET_TIPO_ENTREGA':
      return { ...state, tipoEntrega: action.payload };

    case 'CLEAR':
      return initialState;

    default:
      return state;
  }
};

export const CartProvider = ({ children }) => {
  const [state, dispatch] = useReducer(reducer, initialState);

  const subtotal = state.items.reduce((acc, i) => acc + (parseFloat(i.precio) || 0) * (Number(i.cantidad) || 0), 0);
  // Items por peso cuentan como 1 en el badge (para no mostrar "0.5 items")
  const totalItems = state.items.reduce((acc, i) => acc + (i.vendePorPeso ? 1 : (Number(i.cantidad) || 0)), 0);

  const addItem    = (producto, comercioId, comercioNombre, costoEnvio = 0, cantidad = 1, variantes = null, comisionPorcentaje = 0) =>
    dispatch({ type: 'ADD_ITEM', payload: { producto, comercioId, comercioNombre, costoEnvio, comisionPorcentaje, cantidad, variantes } });
  const removeItem = (id) => dispatch({ type: 'REMOVE_ITEM', payload: id });
  const updateCantidad = (id, cantidad) =>
    dispatch({ type: 'UPDATE_CANTIDAD', payload: { id, cantidad } });
  const updateObservaciones = (id, observaciones) =>
    dispatch({ type: 'UPDATE_OBSERVACIONES', payload: { id, observaciones } });
  const setTipoEntrega = (tipo) => dispatch({ type: 'SET_TIPO_ENTREGA', payload: tipo });
  const clearCart  = () => dispatch({ type: 'CLEAR' });

  return (
    <CartContext.Provider value={{ ...state, subtotal, totalItems, addItem, removeItem, updateCantidad, updateObservaciones, setTipoEntrega, clearCart }}>
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart debe usarse dentro de CartProvider');
  return ctx;
};
