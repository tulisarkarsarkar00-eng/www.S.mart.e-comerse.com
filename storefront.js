async function submitOrder(event) {
  event.preventDefault();

  if (!client) {
    orderMessage.textContent = 'Supabase is not connected.';
    return;
  }

  const form = event.currentTarget;
  const formData = new FormData(form);

  const selected = products.find(
    p => String(p.id) === String(formData.get('product_id'))
  );

  const customerName = String(
    formData.get('customer_name') || ''
  ).trim();

  const className = String(
    formData.get('class_name') || ''
  ).trim();

  const contact = String(
    formData.get('contact') || ''
  ).trim();

  const email = String(
    formData.get('email') || ''
  ).trim().toLowerCase();

  const phoneDigits = contact.replace(/\D/g, '');
  const quantity = Number(formData.get('quantity'));

  if (!customerName || customerName.length > 80) {
    orderMessage.textContent = 'Please enter your name.';
    return;
  }

  if (!className || className.length > 30) {
    orderMessage.textContent = 'Please select your class.';
    return;
  }

  if (phoneDigits.length < 10 || phoneDigits.length > 15) {
    orderMessage.textContent = 'Please enter a valid WhatsApp number.';
    return;
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    orderMessage.textContent = 'Please enter a valid email address.';
    return;
  }

  if (!selected) {
    orderMessage.textContent = 'Please choose a product.';
    return;
  }

  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
    orderMessage.textContent = 'Quantity must be between 1 and 20.';
    return;
  }

  const button = $('order-submit');
  button.disabled = true;
  orderMessage.textContent = 'Sending your request...';

  const item = {
    product_id: selected.id,
    slug: selected.slug || '',
    name: selected.name,
    quantity: quantity,
    unit_price: Number(selected.price)
  };

  const row = {
    customer_name: customerName,
    class_name: className,
    contact: contact,
    email: email,
    items: [item],
    total_amount: Number(selected.price) * quantity,
    status: 'Pending'
  };

  try {
    const { data, error } = await client
      .from('orders')
      .insert(row)
      .select('id')
      .single();

    if (error) throw error;

    orderMessage.textContent =
      'Order request submitted successfully!';

    form.reset();
    updateOrderTotal();

  } catch (error) {
    console.error('Order submission error:', error);

    orderMessage.textContent =
      'Could not send request: ' +
      (error.message || 'Please try again.');

  } finally {
    button.disabled = false;
  }
}
