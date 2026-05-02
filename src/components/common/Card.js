import React from 'react';
import { View, StyleSheet } from 'react-native';
import { COLORS } from '../../constants';

const Card = ({ children, style, elevation = 2 }) => (
  <View style={[styles.card, { elevation }, style]}>
    {children}
  </View>
);

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
});

export default Card;
