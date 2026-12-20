import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  addWishlistItem,
  deleteWishlistItem,
  getMyWishlist,
  updateWishlistItem,
} from '../api.js';
import EmptyState from '../components/EmptyState.jsx';
import { SkeletonLines } from '../components/Skeleton.jsx';
import { useToast } from '../components/Toast.jsx';

export default function WishlistPage() {
  const { eventId } = useParams();
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [newText, setNewText] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editingText, setEditingText] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  async function load() {
    const list = await getMyWishlist(eventId);
    setItems(list);
  }

  useEffect(() => {
    setLoading(true);
    setLoadError('');
    load()
      .catch((err) => setLoadError(err.message))
      .finally(() => setLoading(false));
  }, [eventId]);

  async function onAdd(e) {
    e.preventDefault();
    try {
      const list = await addWishlistItem(eventId, newText);
      setItems(list);
      setNewText('');
      toast.success('Added to your wishlist.');
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function onSaveEdit(itemId) {
    try {
      const list = await updateWishlistItem(eventId, itemId, editingText);
      setItems(list);
      setEditingId(null);
      toast.success('Item updated.');
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function onDelete(itemId) {
    try {
      const list = await deleteWishlistItem(eventId, itemId);
      setItems(list);
      toast.success('Item removed.');
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <section className="card rounded-3xl border border-white/60 p-6 shadow-xl sm:p-9">
      <h2>My wishlist</h2>
      <p className="muted">Only you and the person who draws you will see this after the reveal.</p>

      {loading ? (
        <SkeletonLines lines={4} />
      ) : loadError ? (
        <EmptyState icon="snow" title="Could not load wishlist">
          {loadError}
        </EmptyState>
      ) : items.length === 0 ? (
        <EmptyState icon="gift" title="Your list is empty">
          Add a gift idea below — keep it secret until the reveal.
        </EmptyState>
      ) : (
        <div className="stack">
          {items.map((item) => (
            <div className="wish-item" key={item.id}>
              {editingId === item.id ? (
                <>
                  <input
                    value={editingText}
                    onChange={(e) => setEditingText(e.target.value)}
                  />
                  <button className="btn btn-primary btn-small" type="button" onClick={() => onSaveEdit(item.id)}>
                    Save
                  </button>
                  <button className="btn btn-ghost btn-small" type="button" onClick={() => setEditingId(null)}>
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <span style={{ flex: 1 }}>{item.text}</span>
                  <button
                    className="btn btn-ghost btn-small"
                    type="button"
                    onClick={() => {
                      setEditingId(item.id);
                      setEditingText(item.text);
                    }}
                  >
                    Edit
                  </button>
                  <button className="btn btn-danger btn-small" type="button" onClick={() => onDelete(item.id)}>
                    Delete
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      )}

      <form className="stack" onSubmit={onAdd} style={{ marginTop: 16 }}>
        <label>
          New item
          <input
            value={newText}
            onChange={(e) => setNewText(e.target.value)}
            placeholder="A red mug"
            required
          />
        </label>
        <button className="btn btn-primary" type="submit">
          Add item
        </button>
        <Link className="btn btn-ghost" to={`/event/${eventId}`}>
          Back to event
        </Link>
      </form>
    </section>
  );
}
