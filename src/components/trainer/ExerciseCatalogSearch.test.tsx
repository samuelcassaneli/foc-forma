import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BASE_EXERCISES_CATALOG } from '../../data/exercisesCatalog';
import { ExerciseCatalogSearch } from './ExerciseCatalogSearch';
const renderSearch = (ownerId = 'qa') => {
  const onAdd = vi.fn();
  return { ...render(<ExerciseCatalogSearch ownerId={ownerId} exercises={BASE_EXERCISES_CATALOG} onAdd={onAdd} counts={{}} />), onAdd };
};
describe('catálogo na montagem', () => {
  it('abre vídeo ao clicar e fecha sem perder busca, filtro, foco ou adicionar exercício', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    const { onAdd } = renderSearch();
    fireEvent.change(screen.getByLabelText('Buscar exercício no catálogo'), {target:{value:'supino'}});
    fireEvent.click(within(screen.getByRole('group', {name:'Grupo muscular'})).getByRole('button', {name:'Peito'}));
    const thumb = screen.getByRole('button', {name:'Prévia de Supino Reto com Barra'});
    thumb.focus();
    fireEvent.click(thumb);
    const dialog = screen.getByRole('dialog', {name:'Supino Reto com Barra'});
    fireEvent.click(within(dialog).getByRole('button', {name:'Pausar vídeo'}));
    expect(within(dialog).getByRole('button', {name:'Reproduzir vídeo'})).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', {name:'Fechar'}));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByLabelText('Buscar exercício no catálogo')).toHaveValue('supino');
    await waitFor(() => expect(thumb).toHaveFocus());
    expect(onAdd).not.toHaveBeenCalled();
  });
  it('adiciona repetidamente sem perder busca, mostra poster real e confirmação', () => {
    const { onAdd } = renderSearch();
    fireEvent.change(screen.getByLabelText('Buscar exercício no catálogo'), {target:{value:'supino'}});
    const add = screen.getByRole('button', {name:'Adicionar Supino Reto com Barra'});
    fireEvent.click(add);
    fireEvent.click(screen.getByRole('button', {name:'Adicionar Supino Reto com Barra'}));
    expect(onAdd).toHaveBeenCalledTimes(2);
    expect(screen.getByLabelText('Buscar exercício no catálogo')).toHaveValue('supino');
    expect(screen.getByText('Supino Reto com Barra adicionado ao treino')).toBeInTheDocument();
    expect(document.querySelector('img')?.getAttribute('src')).toContain('/exercise-videos/');
  });
  it('combina chips e recupera estado vazio com sugestão', () => {
    renderSearch();
    fireEvent.click(within(screen.getByRole('group', {name:'Grupo muscular'})).getByRole('button', {name:'Peito'}));
    fireEvent.click(within(screen.getByRole('group', {name:'Equipamento'})).getByRole('button', {name:'Halteres'}));
    expect(screen.getByText('1 exercício encontrado')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Buscar exercício no catálogo'), {target:{value:'xyz'}});
    fireEvent.click(screen.getByRole('button', {name:'Puxada'}));
    expect(screen.getByLabelText('Buscar exercício no catálogo')).toHaveValue('Puxada');
    expect(screen.queryByText('Nenhum exercício com essa combinação')).not.toBeInTheDocument();
  });
  it('persiste favoritos e recentes por conta, sem misturar usuários', () => {
    const { unmount } = renderSearch();
    fireEvent.click(screen.getAllByRole('button', {name:/^Favoritar/})[0]);
    fireEvent.click(screen.getAllByRole('button', {name:/^Adicionar /})[0]);
    unmount();
    const next = renderSearch();
    expect(screen.getByRole('region', {name:'Favoritos'})).toBeInTheDocument();
    next.unmount();
    renderSearch('other');
    expect(screen.queryByRole('region', {name:'Favoritos'})).not.toBeInTheDocument();
  });
  it('tolera armazenamento inválido e limita a primeira renderização', () => {
    localStorage.setItem('foc_catalog_preferences:qa', '{broken');
    renderSearch();
    expect(screen.getAllByRole('button', {name:/^Adicionar /})).toHaveLength(12);
    fireEvent.click(screen.getByRole('button', {name:/Ver mais exercícios/}));
    expect(screen.getAllByRole('button', {name:/^Adicionar /})).toHaveLength(24);
  });
});
